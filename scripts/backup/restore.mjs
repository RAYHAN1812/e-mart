// Rebuilds the shop from a backup, only ever into a new, empty place. See docs/BACKUP_AND_RECOVERY.md.
//   pnpm backup:restore <backup folder> --check    opens and checks the backup, changes nothing
//   pnpm backup:restore <backup folder>            fills the empty database in RESTORE_DATABASE_URL
//   pnpm backup:restore <media folder> --media     uploads the pictures to RESTORE_SUPABASE_URL
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { checkFile, connect, counters, databaseId, fingerprint, loadSettings, main, need } from "./lib.mjs";
import { openFile, passphrase, pgTool, Stop, structure, tables } from "./lib.mjs";
import { listFiles, storage } from "./media.mjs";

const [dir, ...flags] = process.argv.slice(2);
if (!dir || flags.some((f) => !["--check", "--media"].includes(f))) {
  console.error("Use: pnpm backup:restore <backup folder> [--check | --media]");
  process.exit(1);
}
loadSettings();

const contents = async () => {
  try {
    return JSON.parse(await readFile(join(dir, "contents.json"), "utf8"));
  } catch {
    throw new Stop(`${resolve(dir)} has no contents.json, so it is not a finished backup.`);
  }
};

/** Compares the database with the backup's list. Returns what differs, in plain words. */
async function differences(db, list) {
  const found = [];
  const there = Object.fromEntries((await tables(db)).map((t) => [t.name, t.columns]));
  for (const [name, was] of Object.entries(list.tables)) {
    const missing = there[name] ? was.columns.filter((c) => !there[name].includes(c)) : ["the whole table"];
    if (missing.length) {
      found.push(`${name} misses ${missing.join(", ")}`);
      continue;
    }
    const is = await fingerprint(db, name, was.columns);
    if (is.rows !== was.rows) found.push(`${name} has ${is.rows} rows instead of ${was.rows}`);
    else if (is.sum !== was.sum) found.push(`${name} has different contents`);
  }
  const numbers = await counters(db);
  for (const [name, value] of Object.entries(list.counters))
    if (value != null && Number(numbers[name] ?? -1) < Number(value)) found.push(`the counter ${name} is behind`);
  const shape = await structure(db);
  for (const [name, sum] of Object.entries(list.structure))
    if (shape[name] !== sum) found.push(`${name} is built differently`);
  for (const name of Object.keys(shape)) if (!(name in list.structure)) found.push(`${name} is extra`);
  return found;
}

async function database(say) {
  const list = await contents();
  const file = join(dir, list.file.name);
  const phrase = passphrase();
  await checkFile(file, phrase, list.file);
  const rows = (t) => list.tables[`public.${t}`]?.rows ?? 0;
  say(
    `the backup of ${list.madeAt} opens: ${rows("orders")} orders, ${rows("customers")} customers, ${rows("products")} products`,
  );
  if (flags.includes("--check")) return;

  const address = need("RESTORE_DATABASE_URL", "It is the address of the new, empty database.");
  if (databaseId(address) === list.source)
    throw new Stop("That is the database this backup came from. Restore into a new project, never over the live shop.");
  const db = await connect(address);
  const major = Math.floor((await db.query("show server_version_num")).rows[0].server_version_num / 10000);
  if (major < list.postgres)
    throw new Stop(`The new database runs PostgreSQL ${major}; the backup needs ${list.postgres} or newer.`);
  const own = (
    await db.query(
      "select count(*)::int as n from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'v', 'S')",
    )
  ).rows[0].n;
  const people = (await db.query("select count(*)::int as n from auth.users")).rows[0].n;
  if (own || people)
    throw new Stop(
      `That database is not empty (${own} tables, ${people} accounts). Restore only into a new, empty project.`,
    );
  say(`the target ${databaseId(address)} is empty`);

  const psql = pgTool("psql", address, major, ["--no-psqlrc", "--quiet", "--set=ON_ERROR_STOP=1", "--file=-"]);
  psql.child.stdout.resume();
  // If psql stops early its input closes; its own message is the useful one.
  await openFile(file, phrase, psql.child.stdin).then(
    () => psql.child.stdin.end("commit;\n"),
    async (e) => {
      psql.child.kill();
      await psql.done;
      throw e;
    },
  );
  await psql.done;
  say("loaded in one step");

  const wrong = await differences(db, list);
  if (wrong.length) throw new Stop(`The restored copy is not the same:\n  ${wrong.slice(0, 20).join("\n  ")}`);
  say(
    `compared ${Object.keys(list.tables).length} tables and ${Object.keys(list.structure).length} definitions: all the same`,
  );

  // Settings keep full picture addresses. Point them at the new project.
  const pictures = process.env.RESTORE_SUPABASE_URL?.replace(/\/+$/, "");
  if (list.pictures && pictures && list.pictures !== pictures) {
    await db.query("begin; set local session_replication_role = replica");
    const moved = await db.query(
      "update public.settings set value = replace(value::text, $1, $2)::jsonb where position($1 in value::text) > 0",
      [list.pictures, pictures],
    );
    await db.query("commit");
    say(`pointed ${moved.rowCount} settings at the new project's pictures`);
  }
  await db.query("analyze");
  await db.end();
  say("done");
}

async function media(say) {
  const list = await contents();
  const api = storage(
    need("RESTORE_SUPABASE_URL", "It is the new project's address."),
    need("RESTORE_SUPABASE_SECRET_KEY", "It is the new project's secret key."),
  );
  const there = new Set((await listFiles(api)).map((f) => f.key));
  const waiting = Object.entries(list).filter(([key, f]) => !f.deletedInShop && !there.has(key));
  const total = waiting.length;
  const failed = [];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let next = waiting.pop(); next; next = waiting.pop()) {
        const [key, f] = next;
        const body = await readFile(join(dir, key)).catch(() => null);
        const same = body && createHash("sha256").update(body).digest("hex") === f.sha256;
        const slash = key.indexOf("/");
        const sent =
          same &&
          (await api.from(key.slice(0, slash)).upload(key.slice(slash + 1), body, {
            contentType: f.type,
            ...(f.cache ? { cacheControl: String(f.cache).replace(/^max-age=/, "") } : {}),
          }));
        if (!sent || sent.error)
          failed.push(`${key} (${sent ? sent.error.message : "missing or damaged in the backup"})`);
      }
    }),
  );
  say(`pictures: ${total - failed.length} uploaded, ${there.size} were already there`);
  if (failed.length) throw new Stop(`${failed.length} pictures were not restored, for example ${failed[0]}.`);
}

await main(async (say) => (flags.includes("--media") ? media(say) : database(say)));
