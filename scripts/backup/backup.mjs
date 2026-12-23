// Copies the live shop to a folder on this computer. It only reads from the shop. See docs/BACKUP_AND_RECOVERY.md.
//   pnpm backup             database and pictures
//   pnpm backup database    orders, customers, products, settings and sign-in accounts, locked with your passphrase
//   pnpm backup media       pictures (only new ones are downloaded)
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { checkFile, connect, counters, databaseId, fingerprint, loadSettings, lock, main, need } from "./lib.mjs";
import { NOT_KEPT, passphrase, pgTool, Stop, structure, surroundings, tables } from "./lib.mjs";
import { listFiles, storage } from "./media.mjs";

const only = process.argv[2];
if (only && !["database", "media"].includes(only)) {
  console.error("Use: pnpm backup [database|media]");
  process.exit(1);
}
loadSettings();

function folder() {
  const dir = resolve(process.env.BACKUP_DIR ?? "../sadid-mart-backups");
  const inside = relative(process.cwd(), dir);
  if (!inside.startsWith("..") && !isAbsolute(inside))
    throw new Stop("Choose a BACKUP_DIR outside the project folder, so a backup can never be committed.");
  return dir;
}

/** A newer pg_dump starts with a setting that PostgreSQL 16 and older don't know. Only the lines above the first table are read. */
async function* withoutNewSetting(stream) {
  let top = Buffer.alloc(0);
  for await (const part of stream) {
    if (!top) {
      yield part;
      continue;
    }
    top = Buffer.concat([top, part]);
    const end = top.indexOf("\nCOPY ");
    if (end < 0) continue;
    yield top
      .subarray(0, end)
      .toString()
      .replace(/^SET transaction_timeout.*\n/m, "");
    yield top.subarray(end);
    top = null;
  }
  if (top) yield top.toString().replace(/^SET transaction_timeout.*\n/m, "");
}

/** Everything needed to rebuild the shop in an empty Supabase project, as one SQL text. The restore adds the final "commit". */
async function* script(address, major, snapshot, around) {
  yield "begin;\n";
  yield around.before.join("\n") + "\n";
  // A new project gives visitors rights on every new table and function. The original's own rights follow below.
  yield "alter default privileges in schema public revoke all on tables from anon, authenticated, service_role;\n";
  yield "alter default privileges in schema public revoke all on sequences from anon, authenticated, service_role;\n";
  yield "alter default privileges in schema public revoke all on functions from anon, authenticated, service_role;\n";
  const shape = pgTool("pg_dump", address, major, [
    "--schema-only",
    "--schema=public",
    "--no-owner",
    `--snapshot=${snapshot}`,
  ]);
  for await (const line of createInterface({ input: shape.child.stdout, crlfDelay: Infinity }))
    if (line === "CREATE SCHEMA public;") yield "CREATE SCHEMA IF NOT EXISTS public;\n";
    else if (
      !/^(COMMENT ON SCHEMA public|ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin|SET transaction_timeout)/.test(line)
    )
      yield line + "\n";
  await shape.done;
  yield "set session_replication_role = replica;\n"; // no triggers and no order of tables while loading
  const rows = pgTool("pg_dump", address, major, [
    "--data-only",
    "--no-owner",
    "--no-privileges",
    `--snapshot=${snapshot}`,
    "--table=public.*",
    "--table=auth.users",
    "--table=auth.identities",
    ...NOT_KEPT.map((t) => `--exclude-table-data=${t}`),
  ]);
  yield* withoutNewSetting(rows.child.stdout);
  await rows.done;
  yield "set session_replication_role = origin;\n";
  yield around.after.join("\n") + "\n";
}

async function database(root, say) {
  const address = need("BACKUP_DATABASE_URL", "Supabase, Connect, Session pooler shows it.");
  const phrase = passphrase();
  const db = await connect(address);
  // One frozen moment for the counts and both dumps, while the shop keeps selling.
  await db.query("begin isolation level repeatable read read only");
  const snapshot = (await db.query("select pg_export_snapshot() as id")).rows[0].id;
  const major = Math.floor((await db.query("show server_version_num")).rows[0].server_version_num / 10000);
  const madeAt = new Date();
  const list = {};
  for (const t of await tables(db))
    if (!NOT_KEPT.includes(t.name))
      list[t.name] = { ...(await fingerprint(db, t.name, t.columns)), columns: t.columns };
  if (!list["public.orders"] || !list["public.products"]) throw new Stop("This is not the shop's database.");
  const shape = await structure(db);
  const numbers = await counters(db);
  say(`read ${Object.keys(list).length} tables (PostgreSQL ${major})`);

  const name = `db-${madeAt.toISOString().slice(0, 19).replace(/:/g, "-")}Z`;
  const partial = join(root, `${name}.partial`);
  await mkdir(partial, { recursive: true });
  const file = "shop.sql.gz.locked";
  const written = await lock(
    Readable.from(script(address, major, snapshot, await surroundings(db)), { objectMode: false }),
    join(partial, file),
    phrase,
  );
  await db.query("commit");
  await db.end();
  say(`wrote ${(written.bytes / 1e6).toFixed(1)} MB of data, locked`);
  await checkFile(join(partial, file), phrase, written);
  say("opened it again and compared it");

  const git = spawnSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" });
  await writeFile(
    join(partial, "contents.json"),
    JSON.stringify(
      {
        format: 1,
        madeAt: madeAt.toISOString(),
        source: databaseId(address),
        pictures: process.env.BACKUP_SUPABASE_URL?.replace(/\/+$/, "") ?? null,
        postgres: major,
        code: git.status === 0 ? git.stdout.trim() : null,
        file: { name: file, ...written },
        tables: list,
        counters: numbers,
        structure: shape,
      },
      null,
      1,
    ),
  );
  await rename(partial, join(root, name));
  const n = (t) => list[`public.${t}`].rows;
  say(`done: ${n("orders")} orders, ${n("customers")} customers, ${n("products")} products, in ${join(root, name)}`);
}

async function media(root, say) {
  const api = storage(
    need("BACKUP_SUPABASE_URL", "It is the project address, https://….supabase.co."),
    need("BACKUP_SUPABASE_SECRET_KEY", "Supabase, Settings, API keys shows it."),
  );
  const dir = join(root, "media");
  const index = join(dir, "contents.json");
  await mkdir(dir, { recursive: true });
  const known = JSON.parse(await readFile(index, "utf8").catch(() => "{}"));
  const live = await listFiles(api);
  let added = 0;
  let bytes = 0;
  const failed = [];
  const waiting = live.filter((f) => known[f.key]?.changed !== f.changed || known[f.key]?.size !== f.size);
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let f = waiting.pop(); f; f = waiting.pop()) {
        const { data, error } = await api.from(f.bucket).download(f.path);
        if (error) {
          failed.push(f.key);
          continue;
        }
        const body = Buffer.from(await data.arrayBuffer());
        await mkdir(dirname(join(dir, f.key)), { recursive: true });
        await writeFile(join(dir, f.key), body);
        const { key, bucket: _b, path: _p, ...about } = f;
        known[key] = { ...about, sha256: createHash("sha256").update(body).digest("hex") };
        added++;
        bytes += body.length;
      }
    }),
  );
  // Pictures deleted in the shop stay in the backup, marked, so a mistake can be undone.
  const now = new Date().toISOString();
  const there = new Set(live.map((f) => f.key));
  for (const [key, about] of Object.entries(known)) {
    if (there.has(key)) delete about.deletedInShop;
    else about.deletedInShop ??= now;
  }
  await writeFile(index, JSON.stringify(known, null, 1));
  say(`pictures: ${live.length} in the shop, ${added} copied now (${(bytes / 1e6).toFixed(1)} MB), in ${dir}`);
  if (failed.length)
    throw new Stop(`${failed.length} pictures could not be copied, for example ${failed[0]}. Run it again.`);
}

await main(async (say) => {
  const root = folder();
  if (only !== "media") await database(root, say);
  if (only !== "database") await media(root, say);
});
