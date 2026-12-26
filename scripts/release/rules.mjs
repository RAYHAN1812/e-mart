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

/**
 * Anything that writes must name the store it means: the host of the address must contain the text given with
 * --expect-host (e.g. the project reference of the NEW store). This stops a pasted address of another store.
 */
export function hostProblem(url, expected) {
  const host = hostOf(url);
  if (!host) return "DATABASE_URL is not a database address.";
  if (!expected) return "Add --expect-host <part of the store's database host> so the store you mean is checked.";
  if (!host.includes(expected))
    return `The database host (${host}) does not contain "${expected}". Nothing was changed.`;
  return null;
}

/** The files up to and including `last`, to record as already applied (for a store set up before tracking existed). */
export function baselineFiles(files, last) {
  if (last >= TRACKING_FILE) throw new Error(`${last}: a baseline must end before ${TRACKING_FILE}`);
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : 1));
  if (!sorted.some((f) => f.name === last)) throw new Error(`${last} is not one of the update files`);
  return sorted.filter((f) => f.name <= last);
}
