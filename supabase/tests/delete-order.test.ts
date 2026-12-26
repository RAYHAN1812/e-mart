import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, ids, orderPayload, placeOrder, stock } from "./helpers";

let c: Client;
const u: Record<string, string> = {};

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  u.orders = await createUser(c, "orders@example.com", "order_manager");
  u.support = await createUser(c, "support@example.com", "support_agent");
  u.customer = await createUser(c, "a@example.com");
});
afterAll(async () => c?.end());

const num = async (sql: string, params: unknown[] = []) => Number((await c.query(sql, params)).rows[0].n);
const user = (k: string) => ({ role: "authenticated" as const, userId: u[k] });
const remove = (id: string, who = "orders") =>
  as(c, user(who), async () => (await c.query("select public.delete_order($1) as n", [id])).rows[0].n, true);
const to = (id: string, ...steps: string[]) =>
  as(
    c,
    user("orders"),
    async () => {
      for (const s of steps)
        await c.query("select public.set_order_status($1, $2::public.order_status, 'test')", [id, s]);
    },
    true,
  );
const ship = (id: string, status: string) =>
  c.query(
    "insert into public.shipments (order_id, courier, consignment_id, status) values ($1::uuid, 'pathao', $1::text, $2)",
    [id, status],
  );
const customer = async () =>
  (await c.query("select order_count, delivered_count, total_spent, last_order_at from public.customers")).rows[0];

describe("delete_order", () => {
  it("removes an open order with everything that belongs to it and gives the stock and coupon back", async () => {
    const kept = await placeOrder(c, orderPayload());
    const before = await stock(c, ids.kettle);
    const o = await placeOrder(c, orderPayload({ user_id: u.customer }));
    const id = o.order_id;
    const coupon = (
      await c.query(
        "insert into public.coupons (code, kind, value) values ('DEL10', 'percent', 10) returning id, used_count",
      )
    ).rows[0];
    await c.query("update public.orders set coupon_id = $2 where id = $1", [id, coupon.id]);
    await c.query("update public.coupons set used_count = used_count + 1 where id = $1", [coupon.id]);
    await c.query(
      `insert into public.coupon_redemptions (coupon_id, order_id, customer_id, discount)
       select $2, id, customer_id, 1 from public.orders where id = $1`,
      [id, coupon.id],
    );
    await c.query("insert into public.order_notes (order_id, body) values ($1, 'note')", [id]);
    await c.query("insert into public.order_verifications (order_id, verification) values ($1, '{}')", [id]);
    await c.query("insert into public.refunds (order_id, amount, reason) values ($1, 1, 'x')", [id]);
    await c.query(
      `with p as (insert into public.payments (order_id, provider, amount, idempotency_key)
         values ($1::uuid, 'cod', 1, $1::text) returning id)
       insert into public.payment_events (payment_id, provider, event_type, dedupe_key, payload)
         select id, 'cod', 'x', $1::text, '{}' from p`,
      [id],
    );
    await c.query(
      "insert into public.checkout_drafts (session_key, status, order_id) values (gen_random_uuid(), 'converted', $1)",
      [id],
    );
    await c.query(
      `insert into public.notifications (channel, recipient, body, status, related_type, related_id)
       values ('sms', '01711000000', 'x', 'sent', 'order', $1)`,
      [id],
    );
    await ship(id, "Pickup_Cancelled");
    await c.query(
      `insert into public.shipment_events (shipment_id, status, occurred_at) select id, 'x', now() from public.shipments`,
    );

    expect(await remove(id)).toBe(o.number);

    for (const t of ["order_items", "order_status_history"])
      expect(await num(`select count(*) n from public.${t} where order_id <> $1`, [kept.order_id]), t).toBe(0);
    for (const t of [
      "order_notes",
      "order_verifications",
      "refunds",
      "payments",
      "payment_events",
      "shipments",
      "shipment_events",
      "coupon_redemptions",
      "checkout_drafts",
      "notifications",
      "customer_cancellations",
    ])
      expect(await num(`select count(*) n from public.${t}`), t).toBe(0);
    expect((await c.query("select id from public.orders")).rows).toEqual([{ id: kept.order_id }]);
    expect(await stock(c, ids.kettle)).toEqual(before);
    expect(await num("select used_count n from public.coupons where id = $1", [coupon.id])).toBe(coupon.used_count);
    expect((await customer()).order_count).toBe(1);

    const log = (
      await c.query(
        "select actor_id, old_data ->> 'number' as number, created_at from public.audit_logs where action = 'DELETE' and table_name = 'orders'",
      )
    ).rows;
    expect(log).toHaveLength(1);
    expect(log[0]).toMatchObject({ actor_id: u.orders, number: o.number });

    const next = await placeOrder(c, orderPayload());
    expect(Number(next.number)).toBe(Number(o.number) + 1);
    await remove(next.order_id);
  });

  it("needs the right that cancelling needs", async () => {
    const { order_id } = await placeOrder(c, orderPayload({ user_id: u.customer }));
    for (const who of ["support", "customer"]) await expect(remove(order_id, who)).rejects.toThrow(/Not allowed/);
    await expect(as(c, { role: "anon" }, () => c.query("select public.delete_order($1)", [order_id]))).rejects.toThrow(
      /permission denied/,
    );
    expect(await num("select count(*) n from public.orders where id = $1", [order_id])).toBe(1);
  });

  it("refuses while a parcel is live or the goods are on their way, and changes nothing", async () => {
    const { order_id } = await placeOrder(c, orderPayload());
    await ship(order_id, "in_review");
    const held = await stock(c, ids.kettle);
    await expect(remove(order_id)).rejects.toThrow("order_has_parcel");
    await c.query("update public.shipments set status = 'cancelled' where order_id = $1", [order_id]);
    await to(order_id, "confirmed", "processing", "packed", "shipped");
    await expect(remove(order_id)).rejects.toThrow("order_is_shipped");
    expect((await stock(c, ids.kettle)).reserved).toBe(held.reserved - 1);
    await to(order_id, "returned");
    const back = await stock(c, ids.kettle);
    await remove(order_id);
    expect(await stock(c, ids.kettle)).toEqual(back);
  });

  it("takes a delivered order out of the sales counters, and its goods stay sold", async () => {
    const sold = () =>
      num(
        "select p.sold_count n from public.products p join public.product_variants v on v.product_id = p.id where v.id = $1",
        [ids.kettle],
      );
    const [c0, s0] = [await customer(), await sold()];
    const { order_id } = await placeOrder(c, orderPayload());
    await to(order_id, "confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered");
    expect(await sold()).toBe(s0 + 1);
    const left = await stock(c, ids.kettle);
    await remove(order_id);
    expect(await sold()).toBe(s0);
    expect(await customer()).toEqual(c0);
    expect(await stock(c, ids.kettle)).toEqual(left);
  });
});
