import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { as, connect, createUser } from "./helpers";

let c: Client;
let owner: string;
let second: string;
let admin: string;

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", { stdio: "ignore" });
  c = await connect();
  owner = await createUser(c, "owner@test.local", "super_admin");
  admin = await createUser(c, "admin@test.local", "administrator");
}, 60_000);
afterAll(async () => c?.end());

const sql = async (q: string) => {
  await c.query("begin");
  try {
    return await c.query(q);
  } finally {
    await c.query("rollback");
  }
};
const roleId = (key: string) => `(select id from public.roles where key = '${key}')`;

/** Empties the staff table the way the database owner would: on purpose, in one transaction. */
const clearStaff = async () => {
  await c.query("begin");
  await c.query("set local app.allow_last_super_admin_change = 'on'");
  await c.query("delete from public.staff_members");
  await c.query("commit");
};

it("a store with no Super Admin yet can still add staff and then its first owner", async () => {
  await clearStaff();
  await expect(
    c.query(`insert into public.staff_members (user_id, role_id) values ('${admin}', ${roleId("administrator")})`),
  ).resolves.toBeTruthy();
  await expect(sql(`update public.staff_members set active = false where user_id = '${admin}'`)).resolves.toBeTruthy();
  await clearStaff();
  await c.query(`insert into public.staff_members (user_id, role_id) values ('${owner}', ${roleId("super_admin")})`);
  await c.query(`insert into public.staff_members (user_id, role_id) values ('${admin}', ${roleId("administrator")})`);
});

it("the last Super Admin cannot be switched off, changed to another role or deleted", async () => {
  await expect(sql(`update public.staff_members set active = false where user_id = '${owner}'`)).rejects.toThrow(
    /one active Super Admin/,
  );
  await expect(
    sql(`update public.staff_members set role_id = ${roleId("administrator")} where user_id = '${owner}'`),
  ).rejects.toThrow(/one active Super Admin/);
  await expect(sql(`delete from public.staff_members where user_id = '${owner}'`)).rejects.toThrow(
    /one active Super Admin/,
  );
  await expect(sql(`delete from auth.users where id = '${owner}'`)).rejects.toThrow(/one active Super Admin/);
});

it("an administrator can still be removed and changed", async () => {
  await expect(sql(`update public.staff_members set active = false where user_id = '${admin}'`)).resolves.toBeTruthy();
  await expect(sql(`delete from public.staff_members where user_id = '${admin}'`)).resolves.toBeTruthy();
});

it("with a second Super Admin one may step down, but not both in one statement", async () => {
  second = await createUser(c, "second@test.local", "super_admin");
  await expect(
    sql(`update public.staff_members set role_id = ${roleId("administrator")} where user_id = '${owner}'`),
  ).resolves.toBeTruthy();
  await expect(
    sql(`update public.staff_members set active = false where role_id = ${roleId("super_admin")}`),
  ).rejects.toThrow(/one active Super Admin/);
  await c.query(`delete from public.staff_members where user_id = '${second}'`);
});

it("an already inactive Super Admin can be deleted while another is active", async () => {
  second = await createUser(c, "third@test.local", "super_admin");
  await c.query(`update public.staff_members set active = false where user_id = '${second}'`);
  await expect(sql(`delete from public.staff_members where user_id = '${second}'`)).resolves.toBeTruthy();
  await c.query(`delete from public.staff_members where user_id = '${second}'`);
});

it("the role and its permissions are protected", async () => {
  await expect(sql(`delete from public.roles where key = 'super_admin'`)).rejects.toThrow(/cannot be deleted/);
  await expect(sql(`update public.roles set rank = 90 where key = 'super_admin'`)).rejects.toThrow(/lowered/);
  await expect(sql(`update public.roles set key = 'owner' where key = 'super_admin'`)).rejects.toThrow(/renamed/);
  await expect(sql(`delete from public.role_permissions where role_id = ${roleId("super_admin")}`)).rejects.toThrow(
    /keeps every permission/,
  );
  await expect(sql(`update public.roles set rank = 40 where key = 'order_manager'`)).resolves.toBeTruthy();
});

it("a Super Admin permission cannot be moved away, and the tables cannot be truncated", async () => {
  const sa = roleId("super_admin");
  await expect(
    sql(`update public.role_permissions set role_id = ${roleId("support_agent")} where role_id = ${sa}`),
  ).rejects.toThrow(/keeps every permission/);
  for (const t of ["staff_members", "roles", "role_permissions"])
    await expect(sql(`truncate public.${t} cascade`)).rejects.toThrow(/cannot be emptied/);
  // the owner's deliberate override still works for both, and is rolled back here
  await c.query("begin");
  await c.query("set local app.allow_last_super_admin_change = 'on'");
  await c.query(`delete from public.role_permissions where role_id = ${sa}`);
  await c.query("rollback");
});

it("a signed-in user cannot lift the guard by setting the override", async () => {
  // The website reaches the database as `authenticator` and then switches role; only a `postgres` login may override.
  await c.query("begin");
  await c.query("set local session authorization authenticator");
  await c.query("set local role service_role");
  await c.query("select set_config('app.allow_last_super_admin_change', 'on', true)");
  await expect(c.query(`update public.staff_members set active = false where user_id = '${owner}'`)).rejects.toThrow(
    /one active Super Admin/,
  );
  await c.query("rollback");
});

it("the database owner can override it deliberately, in one transaction", async () => {
  await c.query("begin");
  await c.query("set local app.allow_last_super_admin_change = 'on'");
  await c.query(`update public.staff_members set active = false where user_id = '${owner}'`);
  await c.query("rollback");
});

it("the migration record keeps its names and fingerprints fixed and is closed to website users", async () => {
  await c.query(
    "insert into public.schema_migrations (name, sha256) values ('20261230000100_schema_migrations.sql', $1)",
    ["a".repeat(64)],
  );
  await expect(c.query("update public.schema_migrations set sha256 = $1", ["b".repeat(64)])).rejects.toThrow(
    /cannot be changed/,
  );
  await expect(
    c.query("insert into public.schema_migrations (name, sha256) values ('bad name', $1)", ["a".repeat(64)]),
  ).rejects.toThrow();
  await expect(
    as(c, { role: "authenticated", userId: owner }, () => c.query("select * from public.schema_migrations")),
  ).rejects.toThrow(/permission denied/);
  await expect(as(c, { role: "anon" }, () => c.query("select * from public.schema_migrations"))).rejects.toThrow(
    /permission denied/,
  );
  await c.query("update public.schema_migrations set note = 'x'");
});
