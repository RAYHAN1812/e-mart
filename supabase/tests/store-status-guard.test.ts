import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { as, connect, createUser } from "./helpers";

let c: Client;
let owner: string;
let admin: string;
let support: string;

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  owner = await createUser(c, "owner@test.local", "super_admin");
  admin = await createUser(c, "admin@test.local", "administrator");
  support = await createUser(c, "support@test.local", "support_agent");
}, 60_000);
afterAll(async () => c?.end());

const run = (userId: string, sql: string) => as(c, { role: "authenticated", userId }, () => c.query(sql));
const add = `insert into public.settings (key, value, is_public) values ('store.status', '{"ordersPaused":true}', true)`;
const change = `update public.settings set value = '{"ordersPaused":false}' where key = 'store.status'`;

it("lets only a Super Admin pause or reopen ordering", async () => {
  await expect(run(admin, add)).rejects.toThrow(/row-level security/);
  await expect(run(support, add)).rejects.toThrow(/row-level security/);
  await c.query(add);
  expect((await run(admin, change)).rowCount).toBe(0);
  expect((await run(admin, "delete from public.settings where key = 'store.status'")).rowCount).toBe(0);
  // Renaming another row into the guarded key is the same as writing it.
  await c.query("delete from public.settings where key = 'store.status'");
  await expect(
    run(admin, "update public.settings set key = 'store.status' where key = 'checkout.tax'"),
  ).rejects.toThrow(/row-level security/);
  await c.query(add);
  expect((await run(owner, change)).rowCount).toBe(1);
});

it("leaves the other settings as they were", async () => {
  const other = "update public.settings set value = value where key = 'checkout.tax'";
  expect((await run(admin, other)).rowCount).toBe(1);
  expect((await run(support, other)).rowCount).toBe(0);
  const seen = await as(c, { role: "anon" }, () =>
    c.query("select key from public.settings where key = 'store.status'"),
  );
  expect(seen.rowCount).toBe(1);
});
