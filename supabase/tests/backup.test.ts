import { execFileSync, execSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { connect, createUser, orderPayload, placeOrder } from "./helpers";

/** A real backup and a real restore into another, empty database, on every run. */
const server = process.env.LOCAL_DB_URL ?? "postgresql://postgres@localhost:54322";
const copyName = `${process.env.TEST_DB_NAME ?? "pasara_test"}_restored`;
const source = process.env.TEST_DATABASE_URL ?? `${server}/pasara_test`;
const copy = `${server}/${copyName}`;
const dir = mkdtempSync(join(tmpdir(), "sadid-backup-"));
let c: Client;
let backup: string;

const env = {
  ...process.env,
  BACKUP_DATABASE_URL: source,
  BACKUP_DIR: dir,
  BACKUP_PASSPHRASE: "only for this test 1234",
  BACKUP_SUPABASE_URL: "https://old.supabase.co",
  RESTORE_DATABASE_URL: copy,
  RESTORE_SUPABASE_URL: "https://new.supabase.co",
};
/** Runs one of the two tools and returns everything it said, whether it worked or not. */
function tool(name: "backup" | "restore", args: string[], over: Record<string, string> = {}) {
  try {
    const out = execFileSync("node", [`scripts/backup/${name}.mjs`, ...args], {
      env: { ...env, ...over },
      stdio: "pipe",
    });
    return { ok: true, said: out.toString() };
  } catch (e) {
    const { stdout, stderr } = e as { stdout: Buffer; stderr: Buffer };
    return { ok: false, said: `${stdout}${stderr}` };
  }
}
/** An empty database with only what a new Supabase project has. */
async function emptyCopy() {
  const admin = new Client({ connectionString: `${server}/postgres` });
  await admin.connect();
  await admin.query(`drop database if exists ${copyName} with (force)`);
  await admin.query(`create database ${copyName}`);
  await admin.end();
  execSync(`psql ${copy} -q -v ON_ERROR_STOP=1 -f supabase/tests/supabase-shim.sql`, { stdio: "pipe" });
}
const onCopy = async (sql: string) => {
  const db = new Client({ connectionString: copy });
  await db.connect();
  try {
    return (await db.query(sql)).rows;
  } finally {
    await db.end();
  }
};

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  const buyer = await createUser(c, "buyer@example.com");
  await createUser(c, "owner@example.com", "super_admin");
  for (let i = 0; i < 3; i++)
    await placeOrder(
      c,
      orderPayload({ user_id: buyer, customer: { name: "নাম 'with' \\ signs\n", phone: `0171100000${i}` } }),
    );
  await c.query(`insert into public.settings (key, value, is_public)
                 values ('test.picture', '{"url":"https://old.supabase.co/storage/v1/object/public/site-media/a.webp"}', true)`);
  await c.query("insert into public.rate_limits (key, hits) values ('track:01711000000', 3)");
  const made = tool("backup", ["database"]);
  expect(made.said).toContain("3 orders");
  backup = join(
    dir,
    readdirSync(dir).find((f) => f.startsWith("db-"))!,
  );
}, 120_000);

afterAll(async () => {
  await c?.end();
  const admin = new Client({ connectionString: `${server}/postgres` });
  await admin.connect();
  await admin.query(`drop database if exists ${copyName} with (force)`);
  await admin.end();
  rmSync(dir, { recursive: true, force: true });
});

it("locks customers' details: nothing readable is left on the disk", () => {
  expect(readdirSync(backup).sort()).toEqual(["contents.json", "shop.sql.gz.locked"]);
  const list = readFileSync(join(backup, "contents.json"), "utf8");
  for (const text of [list, readFileSync(join(backup, "shop.sql.gz.locked"), "latin1")])
    expect(text).not.toMatch(/01711000|buyer@example|only for this test/);
});

it("rebuilds the same shop in an empty database", async () => {
  await emptyCopy();
  const done = tool("restore", [backup]);
  expect(done.said).toContain("all the same");
  expect(done.said).toContain("pointed 1 settings");
  expect(done.ok).toBe(true);
  // Checked again here without the tool's own comparison.
  const orders = "select number, customer_name, phone, grand_total from public.orders order by number";
  expect(await onCopy(orders)).toEqual((await c.query(orders)).rows);
  const people = "select id, email from auth.users order by email";
  expect(await onCopy(people)).toEqual((await c.query(people)).rows);
  expect(await onCopy("select value ->> 'url' as url from public.settings where key = 'test.picture'")).toEqual([
    { url: "https://new.supabase.co/storage/v1/object/public/site-media/a.webp" },
  ]);
  // Short-lived rows with phone numbers are left out.
  expect(await onCopy("select count(*)::int as n from public.rate_limits")).toEqual([{ n: 0 }]);
  // The next order continues the numbering, and a new account still gets its profile.
  const next = "select last_value::int as n from public.order_number_seq";
  expect(await onCopy(next)).toEqual((await c.query(next)).rows);
  await onCopy("insert into auth.users (email) values ('new@example.com')");
  expect(
    await onCopy(
      "select count(*)::int as n from public.profiles p join auth.users u on u.id = p.id where u.email = 'new@example.com'",
    ),
  ).toEqual([{ n: 1 }]);
});

it("keeps the copy as closed to visitors as the original", async () => {
  const rights = `select p.proname, has_function_privilege('anon', p.oid, 'execute') as anyone from pg_proc p
                   where p.pronamespace = 'public'::regnamespace order by p.oid::regprocedure::text`;
  expect(await onCopy(rights)).toEqual((await c.query(rights)).rows);
  expect((await onCopy(rights)).some((r) => r.proname === "place_order" && r.anyone)).toBe(false);
});

it("never writes over a shop: not the original, not a database that is in use", () => {
  expect(tool("restore", [backup], { RESTORE_DATABASE_URL: source }).said).toContain("never over the live shop");
  const again = tool("restore", [backup]);
  expect(again.ok).toBe(false);
  expect(again.said).toContain("is not empty");
});

it("leaves the target empty when anything goes wrong", async () => {
  await emptyCopy();
  // A target without the sign-in tables' columns can't take the data; the whole restore is undone.
  await onCopy("alter table auth.users drop column raw_user_meta_data");
  expect(tool("restore", [backup]).ok).toBe(false);
  expect(await onCopy("select count(*)::int as n from pg_class where relnamespace = 'public'::regnamespace")).toEqual([
    { n: 0 },
  ]);
});

it("notices a changed row, a missing rule and an opened function", async () => {
  await emptyCopy();
  const list = join(backup, "contents.json");
  const real = readFileSync(list, "utf8");
  const changed = JSON.parse(real);
  changed.tables["public.orders"].sum = "1";
  changed.tables["public.customers"].rows += 1;
  changed.structure["public.orders"] = "0";
  changed.structure["function public.place_order(jsonb)"] = "0";
  writeFileSync(list, JSON.stringify(changed));
  const { ok, said } = tool("restore", [backup]);
  writeFileSync(list, real);
  expect(ok).toBe(false);
  for (const text of [
    "public.orders has different contents",
    "public.customers has",
    "public.orders is built differently",
    "place_order(jsonb) is built differently",
  ])
    expect(said).toContain(text);
});

it("refuses a wrong passphrase, a damaged file, an unfinished backup and a folder inside the project", () => {
  expect(tool("restore", [backup, "--check"]).ok).toBe(true);
  expect(tool("restore", [backup, "--check"], { BACKUP_PASSPHRASE: "some other passphrase" }).said).toContain(
    "passphrase is wrong",
  );
  const file = join(backup, "shop.sql.gz.locked");
  const good = readFileSync(file);
  const bad = Buffer.from(good);
  bad[Math.floor(bad.length / 2)] ^= 1;
  writeFileSync(file, bad);
  expect(tool("restore", [backup, "--check"]).said).toContain("damaged");
  writeFileSync(file, good.subarray(0, 40));
  expect(tool("restore", [backup, "--check"]).said).toContain("missing or not complete");
  writeFileSync(file, good);
  expect(tool("restore", [dir, "--check"]).said).toContain("not a finished backup");
  expect(tool("backup", ["database"], { BACKUP_DIR: "./backups" }).said).toContain("outside the project folder");
  expect(existsSync("backups")).toBe(false);
  expect(tool("backup", ["database"], { BACKUP_PASSPHRASE: "short" }).said).toContain("at least 16");
  expect(tool("backup", ["database"], { BACKUP_DATABASE_URL: `${server}/postgres` }).ok).toBe(false);
});
