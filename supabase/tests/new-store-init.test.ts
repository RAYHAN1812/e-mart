import { execFileSync, spawnSync } from "node:child_process";
import { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";

const BASE = process.env.LOCAL_DB_URL ?? "postgresql://postgres@localhost:54322";
const URL = `${BASE}/pasara_newstore`;
let admin: Client;
let db: Client;

const init = (args: string[]) =>
  spawnSync("node", ["scripts/new-store/init.mjs", ...args], {
    env: { ...process.env, DATABASE_URL: URL },
    encoding: "utf8",
  });
const ok = ["--name", "Second Shop", "--prefix", "ss", "--owner-email", "owner@second.test"];

beforeAll(async () => {
  admin = new Client({ connectionString: `${BASE}/postgres` });
  await admin.connect();
  await admin.query("drop database if exists pasara_newstore with (force)");
  await admin.query("create database pasara_newstore");
  execFileSync("psql", [URL, "-q", "-v", "ON_ERROR_STOP=1", "-f", "supabase/tests/supabase-shim.sql"], {
    stdio: "ignore",
  });
  execFileSync(
    "node",
    ["scripts/release/apply-migrations.mjs", "--apply", "--i-have-approval", "--expect-host", "localhost"],
    {
      env: { ...process.env, DATABASE_URL: URL },
      stdio: "ignore",
    },
  );
  execFileSync("psql", [URL, "-q", "-v", "ON_ERROR_STOP=1", "-f", "supabase/seed.sql"]);
  db = new Client({ connectionString: URL });
  await db.connect();
}, 120_000);
afterAll(async () => {
  await db?.end();
  await admin.query("drop database if exists pasara_newstore with (force)");
  await admin.end();
});

it("refuses wrong answers and an owner who has no sign-in account yet", () => {
  expect(init(["--name", "", "--prefix", "1", "--owner-email", "x"]).status).toBe(2);
  const r = init(ok);
  expect(r.status).toBe(1);
  expect(r.stderr).toContain("no sign-in account");
});

it("a new store starts neutral: no Sadid Mart name, contact or hidden categories", async () => {
  const brand = (await db.query("select value from public.settings where key = 'brand'")).rows[0].value;
  expect(JSON.stringify(brand)).not.toMatch(/sadid/i);
  expect(brand.name).toBe("My Store");
});

it("applying must name the store's host, and a different host is refused", async () => {
  await db.query("insert into auth.users (email) values ('owner@second.test')");
  const none = init([...ok, "--apply", "--i-have-approval"]);
  expect(none.status).toBe(2);
  const wrong = init([...ok, "--apply", "--i-have-approval", "--expect-host", "another-store"]);
  expect(wrong.status).toBe(2);
  expect((await db.query("select count(*)::int n from public.staff_members")).rows[0].n).toBe(0);
});

it("a dry run changes nothing; applying names the store and makes its owner Super Admin", async () => {
  const dry = init(ok);
  expect(dry.status).toBe(0);
  expect(dry.stdout).toContain("Dry run");
  expect((await db.query("select count(*)::int n from public.staff_members")).rows[0].n).toBe(0);
  const done = init([...ok, "--apply", "--i-have-approval", "--expect-host", "localhost"]);
  expect(done.status, done.stderr).toBe(0);
  const brand = (await db.query("select value from public.settings where key = 'brand'")).rows[0].value;
  expect(brand).toMatchObject({ name: "Second Shop", legalName: "Second Shop", orderNumberPrefix: "SS" });
  const staff = (await db.query("select r.key from public.staff_members s join public.roles r on r.id = s.role_id"))
    .rows;
  expect(staff).toEqual([{ key: "super_admin" }]);
});

it("refuses to touch a store that is already in use", () => {
  const r = init([...ok, "--apply", "--i-have-approval", "--expect-host", "localhost"]);
  expect(r.status).toBe(1);
  expect(r.stderr).toContain("already in use");
});
