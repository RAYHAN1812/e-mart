// Shows, and with --apply runs, the database updates a store is missing.   node scripts/release/apply-migrations.mjs
//
//   DATABASE_URL=postgresql://... node scripts/release/apply-migrations.mjs                 dry run: changes nothing
//   ... --apply --i-have-approval                                                          runs each pending file, in order
//   ... --baseline <file> --verified-through <file> [--apply --i-have-approval]            records files as already applied
//   Writing needs --expect-host <the store's project reference>, so a pasted address of another store is refused.
//   --baseline writes what YOU say was applied. This script cannot check it: confirm it in the store first.
//
// The connection address is read from DATABASE_URL, never from a file, and is never printed. Run it from your own
// computer against ONE store at a time. It is not run by CI and never by a deploy. A dry run is the default.
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";
import { addressProblem, baselineFiles, fingerprint, hostProblem, plan, storeOf } from "./rules.mjs";

const args = process.argv.slice(2);
const flag = (n) => args.includes(n);
const value = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const apply = flag("--apply");
const dir = value("--dir") ?? "supabase/migrations";

if (!process.env.DATABASE_URL) {
  console.error("Set DATABASE_URL to the store's database address (Supabase > Connect). It is not printed.");
  process.exit(2);
}
const unsafe = addressProblem(process.env.DATABASE_URL);
if (unsafe) {
  console.error(unsafe);
  process.exit(2);
}
if (apply && !flag("--i-have-approval")) {
  console.error("--apply also needs --i-have-approval: the owner must have said yes to this store's update.");
  process.exit(2);
}

if (apply) {
  const bad = hostProblem(process.env.DATABASE_URL, value("--expect-host"));
  if (bad) {
    console.error(bad);
    process.exit(2);
  }
}
if (value("--baseline") && apply && value("--verified-through") !== value("--baseline")) {
  console.error(
    "Recording a baseline claims these updates are already in the store, and nothing here can check that.\n" +
      "Check the store first, then repeat the file name: --verified-through <the same file name>.",
  );
  process.exit(2);
}

const files = readdirSync(dir)
  .filter((f) => f.endsWith(".sql"))
  .sort()
  .map((name) => ({ name, text: readFileSync(join(dir, name), "utf8") }))
  .map((f) => ({ ...f, sha256: fingerprint(f.text) }));

console.log(`Store: ${storeOf(process.env.DATABASE_URL)}`);
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const table = (await client.query("select to_regclass('public.schema_migrations') as t")).rows[0].t;
  const recorded = table ? (await client.query("select name, sha256 from public.schema_migrations")).rows : [];
  const baseline = value("--baseline");

  if (baseline) {
    if (!table) throw new Error("public.schema_migrations does not exist yet. Run its update file first.");
    const todo = baselineFiles(files, baseline).filter((f) => !recorded.some((r) => r.name === f.name));
    console.log(
      `${apply ? "Recording" : "Would record"} ${todo.length} file(s) as already applied, up to ${baseline}:`,
    );
    for (const f of todo) console.log(`  ${f.name}  ${f.sha256.slice(0, 12)}`);
    if (apply) {
      await client.query("begin");
      for (const f of todo)
        await client.query(
          "insert into public.schema_migrations (name, sha256, note) values ($1, $2, 'baseline: recorded on the operator''s word that it was applied before tracking') on conflict (name) do nothing",
          [f.name, f.sha256],
        );
      await client.query("commit");
      console.log("Done.");
    } else console.log("Dry run: nothing was written. Add --apply --i-have-approval to record them.");
    process.exit(0);
  }

  const { pending, applied, problems } = plan(files, recorded);
  console.log(
    `${files.length} files in the repository, ${applied.length} recorded as applied, ${pending.length} pending.`,
  );
  if (!table) console.log("Note: this store has no schema_migrations table yet, so every file shows as pending.");
  if (problems.length) {
    console.error(`\n${problems.length} problem(s). Nothing will be applied:\n- ${problems.join("\n- ")}`);
    process.exit(1);
  }
  for (const f of pending) console.log(`  pending  ${f.name}  ${f.sha256.slice(0, 12)}`);
  if (!apply) {
    console.log(
      pending.length
        ? "\nDry run: nothing was changed. Add --apply --i-have-approval to run these."
        : "\nNothing to do.",
    );
    process.exit(0);
  }
  if (!table && (await client.query("select to_regclass('public.products') as t")).rows[0].t)
    throw new Error(
      "This store already has its tables but no record of its updates. Record a baseline first (--baseline).",
    );
  // A new store has no record table until its own update file has run: files before that are recorded right after it.
  const ran = [];
  const record = async () => {
    const ok = (await client.query("select to_regclass('public.schema_migrations') as t")).rows[0].t;
    if (!ok) return;
    for (const f of ran.splice(0))
      await client.query(
        "insert into public.schema_migrations (name, sha256) values ($1, $2) on conflict (name) do nothing",
        [f.name, f.sha256],
      );
  };
  for (const f of pending) {
    console.log(`Running ${f.name} ...`);
    await client.query("begin");
    try {
      await client.query(f.text);
      ran.push(f);
      await record();
      await client.query("commit");
    } catch (e) {
      await client.query("rollback");
      throw new Error(`${f.name} failed and was rolled back: ${e.message}`);
    }
  }
  console.log("Done.");
} finally {
  await client.end();
}
