// Pure rules for database update tracking, used by apply-migrations.mjs and tested in src/lib/release-rules.test.ts.
import { createHash } from "node:crypto";

export const MIGRATION_NAME = /^\d{14}_[a-z0-9_]+\.sql$/;

/** SHA-256 of a file's text. Line endings are made LF first: pasting SQL from Windows adds CR characters. */
export function fingerprint(text) {
  return createHash("sha256").update(text.replace(/\r\n?/g, "\n")).digest("hex");
}

/**
 * Compares the update files in the repository with what a store has recorded.
 * files: [{ name, sha256 }] from supabase/migrations. recorded: [{ name, sha256 }] from schema_migrations.
 * Returns { pending, applied, problems }. Any problem means nothing may be applied.
 */
export function plan(files, recorded) {
  const problems = [];
  const names = files.map((f) => f.name);
  for (const n of new Set(names.filter((n, i) => names.indexOf(n) !== i)))
    problems.push(`${n}: two files share this name`);
  for (const f of files)
    if (!MIGRATION_NAME.test(f.name)) problems.push(`${f.name}: name it like 20261231000100_what_it_does.sql`);
  const recordedNames = recorded.map((r) => r.name);
  for (const n of new Set(recordedNames.filter((n, i) => recordedNames.indexOf(n) !== i)))
    problems.push(`${n}: recorded twice`);

  const byName = new Map(files.map((f) => [f.name, f]));
  for (const r of recorded) {
    const f = byName.get(r.name);
    if (!f) problems.push(`${r.name}: recorded as applied, but the file is gone from the repository`);
    else if (f.sha256 !== r.sha256)
      problems.push(`${r.name}: the file was edited after it was applied (fingerprint differs)`);
  }

  const done = new Set(recordedNames);
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const lastApplied = [...done].sort().at(-1) ?? "";
  const pending = sorted.filter((f) => !done.has(f.name));
  for (const f of pending)
    if (f.name < lastApplied)
      problems.push(`${f.name}: sorts before ${lastApplied}, which is already applied, so it would run out of order`);
  return { pending, applied: sorted.filter((f) => done.has(f.name)), problems };
}

/** The update that creates schema_migrations. It cannot be part of a baseline: its table must already exist. */
export const TRACKING_FILE = "20261230000100_schema_migrations.sql";

/** The host name in a database address (never the password), or "" when it is not an address. */
export function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return "";
  }
}

/** Projects these scripts must never open, not even for a dry run: the live Sadid Mart shop and an older copy of it. */
export const BLOCKED_REFS = ["lufnectcaubkkibgsfie", "okujkcszwhtwuuxvonat"];

/** Address settings that would send the connection somewhere other than the host and user name shown in the address. */
const REDIRECTING = ["host", "hostaddr", "port", "user", "dbname", "options", "service"];

const decoded = (text) => {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
};

/**
 * Which store an address opens. Supabase puts the project reference in the host of a direct address
 * (db.<ref>.supabase.co) and in the user name of a shared one (postgres.<ref>@....pooler.supabase.com).
 * Anything else, such as a local test database, is known by its host name.
 */
export function storeOf(url) {
  const host = hostOf(url).toLowerCase();
  if (/\.pooler\.supabase\.(com|co)$/.test(host)) {
    const user = decoded(new URL(url).username);
    return user.includes(".") ? user.slice(user.lastIndexOf(".") + 1).toLowerCase() : "";
  }
  return /^db\.([^.]+)\.supabase\.(co|com)$/.exec(host)?.[1] ?? host;
}

/** Checked before every connection, dry runs included. Messages never contain the password. */
export function addressProblem(url) {
  const host = hostOf(url);
  if (!host) return "DATABASE_URL is not a database address.";
  const { username, searchParams } = new URL(url);
  const where = `${host} ${decoded(username)}`.toLowerCase();
  const blocked = BLOCKED_REFS.find((ref) => where.includes(ref));
  if (blocked) return `${blocked} is a blocked project. Nothing was opened or changed.`;
  const extra = [...searchParams.keys()].find((k) => REDIRECTING.includes(k.toLowerCase()));
  if (extra) return `Remove "${extra}" from the end of the database address: it can point to another store.`;
  if (!storeOf(url))
    return "The shared database address must have the project reference in its user name (postgres.<reference>).";
  return null;
}

/**
 * Anything that writes must name the store it means with --expect-host: the project reference of the NEW store (or, for
 * a database outside Supabase, part of its host). This stops a pasted address of another store.
 */
export function hostProblem(url, expected) {
  const bad = addressProblem(url);
  if (bad) return bad;
  if (!expected) return "Add --expect-host <the store's project reference> so the store you mean is checked.";
  const store = storeOf(url);
  const wanted = expected.trim().toLowerCase();
  const onSupabase = /\.supabase\.(co|com)$/i.test(hostOf(url));
  if (!wanted || (onSupabase ? store !== wanted : !store.includes(wanted)))
    return `The database address (${store}) does not contain "${expected}". Nothing was changed.`;
  return null;
}

/** The files up to and including `last`, to record as already applied (for a store set up before tracking existed). */
export function baselineFiles(files, last) {
  if (last >= TRACKING_FILE) throw new Error(`${last}: a baseline must end before ${TRACKING_FILE}`);
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : 1));
  if (!sorted.some((f) => f.name === last)) throw new Error(`${last} is not one of the update files`);
  return sorted.filter((f) => f.name <= last);
}
