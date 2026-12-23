import type { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { connect } from "./helpers";

/** Unfinished checkouts go after five days; submitted ones and orders never do. */
let c: Client;
beforeAll(async () => {
  c = await connect();
  await c.query("begin");
});
afterAll(async () => {
  await c.query("rollback");
  await c.end();
});

it("removes only unfinished checkouts past their time, and their details from the change log", async () => {
  // The date is set on insert, because every update moves it to now.
  const add = async (name: string, status: string, age: string, held = false) =>
    (
      await c.query(
        `insert into public.checkout_drafts (session_key, customer_name, phone, address_line, status, updated_at, held_at)
         values (gen_random_uuid(), $1, '01700000000', 'Test road', $2, now() - $3::interval, case when $4 then now() end) returning id`,
        [name, status, age, held],
      )
    ).rows[0].id as string;
  const old = await add("old open", "open", "5 days 1 hour");
  const dismissed = await add("old dismissed", "dismissed", "6 days");
  await add("new open", "open", "4 days 23 hours");
  await add("old held", "held", "30 days", true);
  await add("old rejected", "rejected", "30 days", true);
  await add("old converted", "converted", "30 days");
  const orders = (await c.query("select count(*) from public.orders")).rows[0].count;

  expect((await c.query("select public.purge_unfinished_checkouts(5) as n")).rows[0].n).toBeGreaterThanOrEqual(2);
  const left = await c.query(
    "select customer_name from public.checkout_drafts where address_line = 'Test road' order by 1",
  );
  expect(left.rows.map((r) => r.customer_name)).toEqual(["new open", "old converted", "old held", "old rejected"]);
  expect((await c.query("select count(*) from public.orders")).rows[0].count).toBe(orders);

  const log = await c.query("select action, old_data from public.audit_logs where record_id = any($1)", [
    [old, dismissed],
  ]);
  expect(log.rows).toHaveLength(2);
  for (const r of log.rows) {
    expect(r.action).toBe("DELETE");
    expect(r.old_data.status).toMatch(/open|dismissed/);
    expect(JSON.stringify(r.old_data)).not.toMatch(/01700000000|Test road|old open|old dismissed/);
  }
});

it("can't be asked to remove everything, nor be called by visitors or staff", async () => {
  await c.query("savepoint s");
  await expect(c.query("select public.purge_unfinished_checkouts(0)")).rejects.toThrow(/at least one day/);
  await c.query("rollback to s");
  for (const role of ["anon", "authenticated"]) {
    const q = "select has_function_privilege($1, 'public.purge_unfinished_checkouts(integer)', 'execute') as ok";
    expect((await c.query(q, [role])).rows[0].ok).toBe(false);
  }
});
