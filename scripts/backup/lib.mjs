// Shared parts of backup.mjs and restore.mjs. See docs/BACKUP_AND_RECOVERY.md.
import { spawn, spawnSync } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, randomBytes, scrypt } from "node:crypto";
import { createReadStream, createWriteStream, existsSync, readFileSync } from "node:fs";
import { open, stat } from "node:fs/promises";
import { Transform, Writable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { createGunzip, createGzip } from "node:zlib";
import pg from "pg";

/** A problem the person can fix. Shown as one plain line, without a stack trace. */
export class Stop extends Error {}

/** Reads .env.backup.local (never committed: .gitignore covers every .env file). Real variables win. */
export function loadSettings(file = ".env.backup.local") {
  if (!existsSync(file)) return;
  for (const line of readFileSync(file, "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, "$2");
  }
}

export function need(name, why) {
  const value = process.env[name];
  if (!value) throw new Stop(`${name} is missing. ${why}`);
  return value;
}

export function passphrase() {
  const p = need(
    "BACKUP_PASSPHRASE",
    "It locks the backup. Choose at least 16 characters and keep them in a password manager.",
  );
  if (p.length < 16) throw new Stop("BACKUP_PASSPHRASE must be at least 16 characters.");
  return p;
}

// ---- the database ------------------------------------------------------------------------------------------------

/** Which database an address points at, without its password. A Supabase project is known by its reference. */
export function databaseId(address) {
  const u = new URL(address);
  const ref =
    u.hostname.match(/^(?:db\.)?([a-z0-9]{20})\.supabase\.co$/)?.[1] ??
    (/\.pooler\.supabase\.com$/.test(u.hostname) ? decodeURIComponent(u.username).split(".")[1] : undefined);
  return ref ? `supabase:${ref}` : `${u.hostname}:${u.port || 5432}${u.pathname}`;
}

const isLocal = (host) => /^(localhost|127\.0\.0\.1|\[?::1\]?|host\.docker\.internal)$/.test(host);

export async function connect(address) {
  const u = new URL(address);
  const ca = process.env.BACKUP_CA_FILE;
  u.search = "";
  const client = new pg.Client({
    connectionString: u.href,
    // With the certificate from Supabase (Database settings) the server's identity is checked too.
    ssl: isLocal(u.hostname) ? false : ca ? { ca: readFileSync(ca, "utf8") } : { rejectUnauthorized: false },
  });
  try {
    await client.connect();
  } catch (e) {
    throw new Stop(`Could not connect to ${databaseId(address)}: ${e.message}`);
  }
  // Same text form for every value on every server, so checksums can be compared.
  await client.query(
    "set timezone = 'UTC'; set datestyle = 'ISO, YMD'; set intervalstyle = 'postgres'; set extra_float_digits = 1; set bytea_output = 'hex'; set statement_timeout = 0",
  );
  return client;
}

/** Runs pg_dump or psql: the installed one if it is new enough for this server, otherwise the one in Docker. */
export function pgTool(name, address, serverMajor, args) {
  const u = new URL(address);
  const ca = process.env.BACKUP_CA_FILE;
  const env = {
    PGHOST: u.hostname.replace(/^\[|\]$/g, ""),
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
    PGSSLMODE: isLocal(u.hostname) ? "prefer" : ca ? "verify-full" : "require",
    ...(ca && !isLocal(u.hostname) ? { PGSSLROOTCERT: ca } : {}),
  };
  const installed = Number(spawnSync(name, ["--version"], { encoding: "utf8" }).stdout?.match(/\) (\d+)/)?.[1] ?? 0);
  let command = name;
  if (installed < serverMajor) {
    if (spawnSync("docker", ["info"], { stdio: "ignore" }).status !== 0)
      throw new Stop(
        `This needs ${name} version ${serverMajor} or newer (found ${installed || "none"}). ` +
          `Install PostgreSQL ${serverMajor}'s command line tools, or start Docker Desktop, and run this again.`,
      );
    if (isLocal(env.PGHOST)) env.PGHOST = "host.docker.internal";
    const mount = env.PGSSLROOTCERT ? ["-v", `${env.PGSSLROOTCERT}:/ca.crt:ro`] : [];
    if (env.PGSSLROOTCERT) env.PGSSLROOTCERT = "/ca.crt";
    const pass = Object.keys(env).flatMap((k) => ["-e", k]); // names only: values never show in the process list
    command = "docker";
    args = ["run", "--rm", "-i", "--add-host", "host.docker.internal:host-gateway", ...mount, ...pass].concat(
      `postgres:${serverMajor}-alpine`,
      name,
      args,
    );
  }
  const child = spawn(command, args, { env: { ...process.env, ...env }, stdio: ["pipe", "pipe", "pipe"] });
  let said = "";
  child.stderr.on("data", (d) => (said = (said + d).slice(-4000)));
  const done = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (code) => (code === 0 ? resolve() : reject(new Stop(`${name} failed: ${said.trim()}`))));
  });
  done.catch(() => {}); // awaited by the caller; this only stops an early "unhandled" warning
  return { child, done };
}

/** Rows that only matter for a few minutes. They hold phone numbers and addresses, so they are not kept. */
export const NOT_KEPT = ["public.rate_limits"];

/** Every table worth keeping with its columns: the shop's own, plus the sign-in accounts. */
export async function tables(db) {
  const { rows } = await db.query(`
    select format('%I.%I', n.nspname, c.relname) as name,
           array_agg(a.attname::text order by a.attname) filter (where a.attgenerated = '') as columns
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
     where c.relkind in ('r', 'p') and not c.relispartition
       and (n.nspname = 'public' or (n.nspname = 'auth' and c.relname in ('users', 'identities')))
     group by 1 order by 1`);
  return rows;
}

/** Row count and a checksum that doesn't depend on row or column order. */
export async function fingerprint(db, name, columns) {
  const { rows } = await db.query(
    `select count(*)::int as rows, coalesce(sum(hashtextextended(x.doc::text, 0)::numeric), 0)::text as sum
       from ${name} t
       cross join lateral (select jsonb_object_agg(e.key, e.value) as doc
                             from jsonb_each(to_jsonb(t)) e where e.key = any($1)) x`,
    [columns],
  );
  return rows[0];
}

/** Where the numbering stands (order numbers, product numbers, ids). */
export async function counters(db) {
  const { rows } = await db.query(
    "select sequencename as name, last_value::text as value from pg_sequences where schemaname = 'public' order by 1",
  );
  return Object.fromEntries(rows.map((r) => [r.name, r.value]));
}

/**
 * One checksum for each table, view and function: columns, rules, indexes, triggers, access policies and who may use it.
 * After a restore these must be equal, so the copy is as closed to visitors as the original was.
 */
export async function structure(db) {
  await db.query("set search_path = ''");
  const { rows } = await db.query(`
    with roles as (select unnest(array['anon', 'authenticated', 'service_role']) as r),
    rel as (
      select c.oid, c.relkind, format('%I.%I', n.nspname, c.relname) as name, c.relrowsecurity, c.relforcerowsecurity, c.reloptions
        from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p', 'v', 'm', 'S')),
    part as (
      select oid, 'self' as kind, concat(relkind, ' ', relrowsecurity, relforcerowsecurity, reloptions::text) as line from rel
      union all
      select r.oid, 'column', concat(a.attname, ' ', pg_catalog.format_type(a.atttypid, a.atttypmod), a.attnotnull, a.attidentity, a.attgenerated,
                                     pg_catalog.pg_get_expr(d.adbin, d.adrelid))
        from rel r join pg_catalog.pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped
        left join pg_catalog.pg_attrdef d on d.adrelid = a.attrelid and d.adnum = a.attnum
      union all
      select r.oid, 'constraint', concat(k.conname, ' ', pg_catalog.pg_get_constraintdef(k.oid)) from rel r join pg_catalog.pg_constraint k on k.conrelid = r.oid
       where k.contype <> 'n'
      union all
      select r.oid, 'index', pg_catalog.pg_get_indexdef(i.indexrelid) from rel r join pg_catalog.pg_index i on i.indrelid = r.oid
      union all
      select r.oid, 'trigger', pg_catalog.pg_get_triggerdef(t.oid) from rel r join pg_catalog.pg_trigger t on t.tgrelid = r.oid and not t.tgisinternal
      union all
      select r.oid, 'policy', concat(p.polname, ' ', p.polcmd, p.polpermissive, pg_catalog.pg_get_expr(p.polqual, p.polrelid), ' check ',
                                     pg_catalog.pg_get_expr(p.polwithcheck, p.polrelid), ' to ',
                                     (select string_agg(case when x = 0 then 'public' else pg_catalog.pg_get_userbyid(x)::text end, ','
                                                        order by case when x = 0 then 'public' else pg_catalog.pg_get_userbyid(x)::text end)
                                        from unnest(p.polroles) x))
        from rel r join pg_catalog.pg_policy p on p.polrelid = r.oid
      union all
      select r.oid, 'view', pg_catalog.pg_get_viewdef(r.oid) from rel r where r.relkind in ('v', 'm')
      union all
      select r.oid, 'right', concat(roles.r, ' ', w, pg_catalog.has_table_privilege(roles.r, r.oid, w))
        from rel r, roles, unnest(array['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger']) w where r.relkind <> 'S'
      union all
      select r.oid, 'right', concat(roles.r, ' ', w, pg_catalog.has_sequence_privilege(roles.r, r.oid, w))
        from rel r, roles, unnest(array['usage', 'select', 'update']) w where r.relkind = 'S'
      union all
      select r.oid, 'column right', concat(a.attname, ' ', roles.r, ' ', w, pg_catalog.has_column_privilege(roles.r, r.oid, a.attnum, w))
        from rel r join pg_catalog.pg_attribute a on a.attrelid = r.oid and a.attnum > 0 and not a.attisdropped, roles,
             unnest(array['select', 'insert', 'update']) w where r.relkind <> 'S')
    select rel.name, md5(string_agg(part.kind || ':' || part.line, chr(10) order by part.kind, part.line collate "C")) as sum
      from rel join part using (oid) group by 1
    union all
    select 'function ' || p.oid::regprocedure::text,
           md5(concat(replace(p.prosrc, chr(13), ''), p.prosecdef, p.provolatile, p.proconfig::text, pg_catalog.pg_get_function_result(p.oid),
                      (select string_agg(concat(r, pg_catalog.has_function_privilege(r, p.oid, 'execute')), ',' order by r) from roles)))
      from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prokind in ('f', 'p')
     order by 1`);
  await db.query("reset search_path");
  return Object.fromEntries(rows.map((r) => [r.name, r.sum]));
}

/**
 * The parts of the shop that live outside its own schema, as SQL: the extensions it uses, the trigger on new accounts,
 * and the picture storage's folders and access rules.
 */
export async function surroundings(db) {
  await db.query("set search_path = ''"); // so every name is written out in full
  const list = async (sql) => (await db.query(sql)).rows.map((r) => r.line);
  const before = await list(`
    select format('create extension if not exists %I with schema extensions;', e.extname) as line
      from pg_extension e join pg_namespace n on n.oid = e.extnamespace where n.nspname = 'extensions' order by 1`);
  const after = await list(`
    select pg_get_triggerdef(t.oid) || ';' as line
      from pg_trigger t join pg_proc p on p.oid = t.tgfoid join pg_namespace n on n.oid = p.pronamespace
     where t.tgrelid = to_regclass('auth.users') and not t.tgisinternal and n.nspname = 'public' order by 1`);
  if ((await db.query("select to_regclass('storage.buckets') is not null as ok")).rows[0].ok) {
    after.push(
      ...(await list(`
        select format('insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values (%L, %L, %L, %L, %L) on conflict (id) do nothing;',
                      id, name, public, file_size_limit, allowed_mime_types) as line from storage.buckets order by id`)),
      ...(await list(`
        select format('create policy %I on storage.objects as %s for %s to %s%s%s;', policyname, permissive, cmd,
                      (select string_agg(quote_ident(r), ', ') from unnest(roles) r),
                      ' using (' || qual || ')', ' with check (' || with_check || ')') as line
          from pg_policies where schemaname = 'storage' and tablename = 'objects' order by policyname`)),
    );
  }
  await db.query("reset search_path");
  return { before, after };
}

// ---- the locked file ---------------------------------------------------------------------------------------------
// Layout: "SMB1", 16 bytes salt, 12 bytes nonce, the gzipped text locked with AES-256-GCM, 16 bytes tag.
// The key comes from the passphrase through scrypt. Any change to the file, or a wrong passphrase, fails the tag.

const MAGIC = Buffer.from("SMB1");
const HEAD = MAGIC.length + 16 + 12;
const TAG = 16;
const deriveKey = (phrase, salt) =>
  promisify(scrypt)(phrase.normalize("NFKC"), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });

const counting = () => {
  const hash = createHash("sha256");
  let bytes = 0;
  const tap = new Transform({
    transform(chunk, _enc, next) {
      hash.update(chunk);
      bytes += chunk.length;
      next(null, chunk);
    },
  });
  return { tap, result: () => ({ sha256: hash.digest("hex"), bytes }) };
};

export async function lock(source, file, phrase) {
  const salt = randomBytes(16);
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", await deriveKey(phrase, salt), nonce);
  const out = createWriteStream(file, { mode: 0o600 });
  out.write(Buffer.concat([MAGIC, salt, nonce]));
  const count = counting();
  await pipeline(source, count.tap, createGzip({ level: 6 }), cipher, out, { end: false });
  await new Promise((resolve, reject) => out.on("error", reject).end(cipher.getAuthTag(), resolve));
  return count.result();
}

async function unlock(file, phrase, target, options = {}) {
  const size = await stat(file).then(
    (s) => s.size,
    () => 0,
  );
  const handle = size > HEAD + TAG ? await open(file) : null;
  if (!handle) throw new Stop(`${file} is missing or not complete.`);
  const head = Buffer.alloc(HEAD);
  const tag = Buffer.alloc(TAG);
  await handle.read(head, 0, HEAD, 0);
  await handle.read(tag, 0, TAG, size - TAG);
  await handle.close();
  if (!head.subarray(0, 4).equals(MAGIC)) throw new Stop(`${file} is not a backup made by this tool.`);
  const decipher = createDecipheriv("aes-256-gcm", await deriveKey(phrase, head.subarray(4, 20)), head.subarray(20));
  decipher.setAuthTag(tag);
  await pipeline(
    createReadStream(file, { start: HEAD, end: size - TAG - 1 }),
    decipher,
    createGunzip(),
    target,
    options,
  );
}

/** Opens the file completely and compares it with what was written. Nothing is used before this has passed. */
export async function checkFile(file, phrase, expected) {
  const count = counting();
  const nowhere = new Writable({ write: (_chunk, _enc, next) => next() });
  count.tap.pipe(nowhere);
  try {
    await unlock(file, phrase, count.tap);
  } catch (e) {
    // The lock's own answer, or gzip meeting nonsense: both mean the text isn't what was locked.
    if (/authenticate|Unsupported state/.test(e.message) || String(e.code).startsWith("Z_"))
      throw new Stop("The backup can't be opened: the passphrase is wrong or the file is damaged.");
    throw e;
  }
  const got = count.result();
  if (got.sha256 !== expected.sha256 || got.bytes !== expected.bytes)
    throw new Stop("The backup file doesn't match its list. Use another backup.");
}

/** Streams the text into `target` and leaves it open, so the caller decides whether the work is kept. */
export const openFile = (file, phrase, target) => unlock(file, phrase, target, { end: false });

/** Runs a command line tool's main function with plain error messages. */
export async function main(run) {
  const started = Date.now();
  try {
    await run((text) => console.log(`${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s  ${text}`));
  } catch (e) {
    console.error(e instanceof Stop ? `Stopped: ${e.message}` : e);
    process.exit(1); // an open connection would keep the program waiting
  }
}
