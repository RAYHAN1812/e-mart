import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { as, connect, createUser, orderPayload, placeOrder } from "./helpers";

let c: Client;
beforeEach(async () => {
  await c?.end();
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
});
afterAll(async () => c?.end());

describe("checkout verification schema", () => {
  it("accepts held, approved and rejected, rejects other statuses, and keeps one record per checkout key", async () => {
    const key = crypto.randomUUID();
    await c.query(
      `insert into public.checkout_drafts (session_key, status, checkout_key, phone, verification, hold_reason, held_at)
       values ($1, 'held', $1, '01712345678', '{"decision":"hold"}', 'test', now())`,
      [key],
    );
    await expect(
      c.query(
        `insert into public.checkout_drafts (session_key, status, checkout_key) values (gen_random_uuid(), 'held', $1)`,
        [key],
      ),
    ).rejects.toThrow(/duplicate key/);
    await c.query(`update public.checkout_drafts set status = 'approved' where checkout_key = $1`, [key]);
    await c.query(`update public.checkout_drafts set status = 'rejected' where checkout_key = $1`, [key]);
    await expect(
      c.query(`update public.checkout_drafts set status = 'bogus' where checkout_key = $1`, [key]),
    ).rejects.toThrow();
  });

  it("starts with checkout verification switched off", async () => {
    const { rows } = await c.query(`select value from public.settings where key = 'checkout.verification'`);
    expect(rows[0].value).toEqual({ enabled: false });
  });

  it("keeps order verification in a table only staff can read", async () => {
    const { rows } = await c.query(
      `select policyname, cmd from pg_policies where tablename = 'order_verifications' and schemaname = 'public'`,
    );
    expect(rows).toEqual([{ policyname: "staff read order verifications", cmd: "SELECT" }]);
  });

  it("audits changes to held checkouts", async () => {
    const key = crypto.randomUUID();
    await c.query(`insert into public.checkout_drafts (session_key, status, checkout_key) values ($1, 'held', $1)`, [
      key,
    ]);
    await c.query(`update public.checkout_drafts set status = 'rejected' where checkout_key = $1`, [key]);
    const { rows } = await c.query(
      `select action from public.audit_logs where table_name = 'checkout_drafts' and new_data ->> 'checkout_key' = $1`,
      [key],
    );
    expect(rows.map((r) => r.action)).toEqual(["UPDATE"]);
  });

  it("lets only staff who can act on orders read a stored verification (support agents and shoppers cannot)", async () => {
    const orders = await createUser(c, "om@example.com", "order_manager");
    const support = await createUser(c, "sa@example.com", "support_agent");
    const shopper = await createUser(c, "shop@example.com");
    const o = await placeOrder(c, orderPayload({ user_id: shopper }));
    await c.query(
      `insert into public.order_verifications (order_id, verification) values ($1, '{"decision":"pass"}')`,
      [o.order_id],
    );
    const n = async () => Number((await c.query(`select count(*) n from public.order_verifications`)).rows[0].n);
    await as(c, { role: "authenticated", userId: orders }, async () => expect(await n()).toBe(1));
    await as(c, { role: "authenticated", userId: support }, async () => expect(await n()).toBe(0));
    await as(c, { role: "authenticated", userId: shopper }, async () => expect(await n()).toBe(0));
  });
});
