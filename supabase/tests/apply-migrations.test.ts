import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";

const BASE = process.env.LOCAL_DB_URL ?? "postgresql://postgres@localhost:54322";
const URL = `${BASE}/pasara_apply`;
const files = readdirSync("supabase/migrations")
  .filter((f) => f.endsWith(".sql"))
  .sort();
const HOST = ["--expect-host", "localhost"];
const TRACKING = "20261230000100_schema_migrations.sql";
let admin: Client;

const run = (args: string[], dir = "supabase/migrations", url = URL) =>
  spawnSync("node", ["scripts/release/apply-migrations.mjs", "--dir", dir, ...args], {
    env: { ...process.env, DATABASE_URL: url },
    encoding: "utf8",
  });

beforeAll(async () => {
  admin = new Client({ connectionString: `${BASE}/postgres` });
  await admin.connect();
  await admin.query("drop database if exists pasara_apply with (force)");
  await admin.query("create database pasara_apply");
  execFileSync("psql", [URL, "-q", "-v", "ON_ERROR_STOP=1", "-f", "supabase/tests/supabase-shim.sql"]);
}, 60_000);
afterAll(async () => {
  await admin.query("drop database if exists pasara_apply with (force)");
  await admin.end();
});

it("a dry run on a new store lists every file and changes nothing", async () => {
  const r = run([]);
  expect(r.status).toBe(0);
  expect(r.stdout).toContain(`${files.length} pending`);
  expect(r.stdout).toContain("Dry run");
  const c = new Client({ connectionString: URL });
  await c.connect();
  expect((await c.query("select to_regclass('public.products') t")).rows[0].t).toBeNull();
  await c.end();
});

it("--apply is refused without the approval flag", () => {
  expect(run(["--apply"]).status).toBe(2);
});

it("--apply names the store it means: no host given, or the wrong one, is refused", () => {
  const none = run(["--apply", "--i-have-approval"]);
  expect(none.status).toBe(2);
  expect(none.stderr).toContain("--expect-host");
  const wrong = run(["--apply", "--i-have-approval", "--expect-host", "other-store-ref"]);
  expect(wrong.status).toBe(2);
  expect(wrong.stderr).toContain("does not contain");
  expect(none.stderr + wrong.stderr).not.toContain("postgres@");
});

it("applying to a new store runs every file once and records all of them", async () => {
  const r = run(["--apply", "--i-have-approval", ...HOST], "supabase/migrations");
  expect(r.status, r.stderr).toBe(0);
  const c = new Client({ connectionString: URL });
  await c.connect();
  const rows = (await c.query("select name, sha256 from public.schema_migrations order by name")).rows;
  expect(rows.map((x) => x.name)).toEqual(files);
  expect(rows.every((x) => /^[0-9a-f]{64}$/.test(x.sha256))).toBe(true);
  await c.end();
  const again = run([]);
  expect(again.status).toBe(0);
  expect(again.stdout).toContain("0 pending");
}, 120_000);

it("a file edited after it was applied stops everything", () => {
  const dir = mkdtempSync(join(tmpdir(), "mig-"));
  cpSync("supabase/migrations", dir, { recursive: true });
  writeFileSync(join(dir, files[1]), "-- changed\nselect 1;\n");
  const r = run(["--apply", "--i-have-approval", ...HOST], dir);
  expect(r.status).toBe(1);
  expect(r.stderr).toContain("edited after it was applied");
});

it("a baseline needs the operator to confirm it, and cannot reach the tracking file", async () => {
  const c = new Client({ connectionString: URL });
  await c.connect();
  await c.query("delete from public.schema_migrations");
  const last = files[files.indexOf(TRACKING) - 1];
  const unconfirmed = run(["--baseline", last, "--apply", "--i-have-approval", ...HOST]);
  expect(unconfirmed.status).toBe(2);
  expect(unconfirmed.stderr).toContain("--verified-through");
  const past = run([
    "--baseline",
    files.at(-1)!,
    "--verified-through",
    files.at(-1)!,
    "--apply",
    "--i-have-approval",
    ...HOST,
  ]);
  expect(past.status).not.toBe(0);
  expect((await c.query("select count(*)::int n from public.schema_migrations")).rows[0].n).toBe(0);
  await c.end();
});

it("a store that kept no record can be given a baseline, as a dry run first", async () => {
  const c2 = new Client({ connectionString: URL });
  await c2.connect();
  const last = files[files.indexOf(TRACKING) - 1];
  const dry = run(["--baseline", last]);
  expect(dry.status).toBe(0);
  expect(dry.stdout).toContain("Dry run");
  expect((await c2.query("select count(*)::int n from public.schema_migrations")).rows[0].n).toBe(0);
  const done = run(["--baseline", last, "--verified-through", last, "--apply", "--i-have-approval", ...HOST]);
  expect(done.status, done.stderr).toBe(0);
  const n = files.indexOf(TRACKING);
  expect((await c2.query("select count(*)::int n from public.schema_migrations")).rows[0].n).toBe(n);
  expect(run([]).stdout).toContain(`${files.length - n} pending`);
  await c2.end();
});
