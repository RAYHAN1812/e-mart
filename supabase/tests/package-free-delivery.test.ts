import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { as, connect, ids, orderPayload, placeOrder } from "./helpers";

let c: Client;
beforeEach(async () => {
  await c?.end();
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  await c.query("update public.delivery_zones set free_shipping_threshold = 300000 where code = 'dhaka_city'");
});
afterAll(async () => c?.end());

const quote = (items: unknown) =>
  as(c, { role: "service_role" }, async () => {
    const { rows } = await c.query("select public.compute_quote($1::jsonb, 'Dhaka', 'dhanmondi', null) as q", [
      JSON.stringify(items),
    ]);
    return rows[0].q as { delivery_fee: number; total: number; subtotal: number; free_delivery_offer: boolean };
  });

describe("per-package free delivery", () => {
  it("charges delivery normally until the package is marked free", async () => {
    const items = [{ variant_id: ids.kettle, quantity: 1 }];
    const before = await quote(items);
    expect(before.delivery_fee).toBeGreaterThan(0);
    await c.query(`update public.product_variants set options = options || '{"_free_delivery":"1"}' where id = $1`, [
      ids.kettle,
    ]);
    const after = await quote(items);
    expect(after.delivery_fee).toBe(0);
    expect(after.total).toBe(before.total - before.delivery_fee);
    expect(after.free_delivery_offer).toBe(true);
  });

  it("is used by place_order, so the order total matches the quote", async () => {
    await c.query(`update public.product_variants set options = options || '{"_free_delivery":"1"}' where id = $1`, [
      ids.kettle,
    ]);
    const r = await placeOrder(c, orderPayload());
    expect(r.grand_total).toBe(165000);
    const { rows } = await c.query("select free_delivery from public.order_items where order_id = $1", [r.order_id]);
    expect(rows).toEqual([{ free_delivery: true }]);
    // The admin reads it as the signed-in staff member.
    const can = await c.query(
      "select has_column_privilege('authenticated', 'public.order_items', 'free_delivery', 'select') ok",
    );
    expect(can.rows[0].ok).toBe(true);
  });

  it("does not affect other packages", async () => {
    await c.query(`update public.product_variants set options = options || '{"_free_delivery":"1"}' where id = $1`, [
      ids.kettle,
    ]);
    const other = await quote([{ variant_id: ids.fan, quantity: 1 }]);
    expect(other.delivery_fee).toBeGreaterThan(0);
  });
});

describe("device order lock", () => {
  const claim = (hash: string, secs = 30) =>
    as(
      c,
      { role: "service_role" },
      async () => {
        const { rows } = await c.query("select public.claim_device_lock($1, $2) as ok", [hash, secs]);
        return rows[0].ok as boolean;
      },
      true,
    );
  const release = (hash: string) =>
    as(c, { role: "service_role" }, async () => c.query("select public.release_device_lock($1)", [hash]), true);

  it("lets only one simultaneous order through, and frees it after release", async () => {
    const h = "abcdef0123456789abcdef0123456789";
    expect(await claim(h)).toBe(true);
    expect(await claim(h)).toBe(false);
    await release(h);
    expect(await claim(h)).toBe(true);
  });

  it("can't be called by shoppers", async () => {
    await expect(
      as(c, { role: "anon" }, () => c.query("select public.claim_device_lock('abcdef0123456789')")),
    ).rejects.toThrow();
  });
});
