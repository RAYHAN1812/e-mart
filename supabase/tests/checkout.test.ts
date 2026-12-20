import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { connect, ids, orderPayload, placeOrder, stock } from "./helpers";

let c: Client;
const reset = () =>
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });

beforeEach(async () => {
  await c?.end();
  reset();
  c = await connect();
  // Tests pin the Dhaka free-shipping threshold to ৳3,000 so small orders pay delivery.
  await c.query("update public.delivery_zones set free_shipping_threshold = 300000 where code = 'dhaka_city'");
});
afterAll(async () => c?.end());

describe("checkout totals", () => {
  it("charges the zone fee, then waives it above the free-shipping threshold", async () => {
    const small = await placeOrder(c, orderPayload());
    expect(small.grand_total).toBe(165000 + 7000);
    const big = await placeOrder(c, orderPayload({ items: [{ variant_id: ids.headphones, quantity: 1 }] }));
    expect(big.grand_total).toBe(345000);
  });

  it("uses the outside-Dhaka default zone and adds product surcharges", async () => {
    const r = await placeOrder(
      c,
      orderPayload({
        address: { division: "Rajshahi", district: "Bogura", area: "Sadar", address_line: "Main road 10" },
        items: [{ variant_id: ids.fan, quantity: 1 }],
      }),
    );
    expect(r.grand_total).toBe(420000 + 10000 + 5000);
  });

  it("uses area-level overrides inside a district", async () => {
    const r = await placeOrder(
      c,
      orderPayload({ address: { division: "Dhaka", district: "Dhaka", area: "Savar", address_line: "Bazar road 5" } }),
    );
    expect(r.grand_total).toBe(165000 + 10000);
  });

  it("rejects a total the shopper did not see", async () => {
    await expect(placeOrder(c, orderPayload({ expected_total: 1 }))).rejects.toThrow("total_changed");
  });

  it("adds exclusive VAT and only reports inclusive VAT", async () => {
    await c.query(`update public.settings set value = '{"rate_bps":500,"inclusive":false}' where key = 'checkout.tax'`);
    const r = await placeOrder(c, orderPayload());
    expect(r.grand_total).toBe(165000 + 7000 + 8250);
    await c.query(`update public.settings set value = '{"rate_bps":500,"inclusive":true}' where key = 'checkout.tax'`);
    const r2 = await placeOrder(c, orderPayload({ customer: { name: "Other", phone: "01811000000" } }));
    expect(r2.grand_total).toBe(165000 + 7000);
  });

  it("refuses draft products and unknown variants", async () => {
    await expect(placeOrder(c, orderPayload({ items: [{ variant_id: ids.draft, quantity: 1 }] }))).rejects.toThrow(
      "checkout_invalid",
    );
    await expect(
      placeOrder(c, orderPayload({ items: [{ variant_id: "00000000-0000-4000-d000-0000000000ff", quantity: 1 }] })),
    ).rejects.toThrow("checkout_invalid");
  });

  it("validates phone numbers", async () => {
    await expect(placeOrder(c, orderPayload({ customer: { name: "A B", phone: "12345" } }))).rejects.toThrow(
      "invalid_phone",
    );
    const ok = await placeOrder(c, orderPayload({ customer: { name: "A B", phone: "+8801911000000" } }));
    expect(ok.number).toMatch(/^\d{5,}$/);
    expect(Number(ok.number)).toBeGreaterThanOrEqual(10001);
    const next = await placeOrder(c, orderPayload({ customer: { name: "B Two", phone: "01712345679", email: null } }));
    expect(Number(next.number)).toBeGreaterThan(Number(ok.number));
  });
});

describe("order numbers", () => {
  it("are unique and sequential per day", async () => {
    const a = await placeOrder(c, orderPayload());
    const b = await placeOrder(c, orderPayload());
    expect(Number(b.number.slice(-5))).toBe(Number(a.number.slice(-5)) + 1);
  });
});

describe("stock", () => {
  it("reserves on order, deducts on shipping, releases on cancel", async () => {
    const o = await placeOrder(c, orderPayload({ items: [{ variant_id: ids.headphones, quantity: 2 }] }));
    expect(await stock(c, ids.headphones)).toEqual({ on_hand: 5, reserved: 2 });

    for (const s of ["confirmed", "processing", "packed", "shipped"]) {
      await c.query("select public.set_order_status($1, $2::public.order_status)", [o.order_id, s]);
    }
    expect(await stock(c, ids.headphones)).toEqual({ on_hand: 3, reserved: 0 });

    const o2 = await placeOrder(c, orderPayload({ items: [{ variant_id: ids.headphones, quantity: 1 }] }));
    expect(await stock(c, ids.headphones)).toEqual({ on_hand: 3, reserved: 1 });
    await c.query("select public.set_order_status($1, 'cancelled')", [o2.order_id]);
    expect(await stock(c, ids.headphones)).toEqual({ on_hand: 3, reserved: 0 });
  });

  it("refuses to oversell", async () => {
    await expect(placeOrder(c, orderPayload({ items: [{ variant_id: ids.headphones, quantity: 6 }] }))).rejects.toThrow(
      "checkout_invalid",
    );
  });

  it("never oversells under concurrent checkouts", async () => {
    const c2 = await connect();
    const p = orderPayload({ items: [{ variant_id: ids.fan, quantity: 2 }] });
    const results = await Promise.allSettled([
      placeOrder(c, p),
      placeOrder(c2, { ...p, customer: { name: "Second", phone: "01911222333" } }),
    ]);
    await c2.end();
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await stock(c, ids.fan)).toEqual({ on_hand: 3, reserved: 2 });
  });

  it("restocks returned items and marks COD paid on delivery", async () => {
    const o = await placeOrder(c, orderPayload());
    for (const s of ["confirmed", "processing", "packed", "shipped", "out_for_delivery", "delivered"]) {
      await c.query("select public.set_order_status($1, $2::public.order_status)", [o.order_id, s]);
    }
    const { rows } = await c.query("select payment_status from public.orders where id = $1", [o.order_id]);
    expect(rows[0].payment_status).toBe("paid");
    await c.query("select public.set_order_status($1, 'returned')", [o.order_id]);
    expect(await stock(c, ids.kettle)).toEqual({ on_hand: 20, reserved: 0 });
  });

  it("blocks skipped or backwards status changes", async () => {
    const o = await placeOrder(c, orderPayload());
    await expect(c.query("select public.set_order_status($1, 'delivered')", [o.order_id])).rejects.toThrow(
      "invalid_transition",
    );
  });
});

describe("coupons", () => {
  const coupon = (sql: string) => c.query(sql);

  it("applies a capped percentage to eligible categories only", async () => {
    await coupon(`insert into public.coupons (code, kind, value, max_discount, category_ids)
      values ('AUDIO10', 'percent', 10, 20000, array['${ids.electronicsCategory}']::uuid[])`);
    const r = await placeOrder(
      c,
      orderPayload({
        coupon_code: "audio10",
        items: [
          { variant_id: ids.headphones, quantity: 1 },
          { variant_id: ids.kettle, quantity: 1 },
        ],
      }),
    );
    // 10% of 3,450 = 345, capped at 200; kettle not eligible. Subtotal after discount 4,900 >= 1,500 threshold.
    expect(r.grand_total).toBe(345000 + 165000 - 20000);
    const { rows } = await c.query(
      "select sum(discount_allocated)::int d from public.order_items where order_id = $1",
      [r.order_id],
    );
    expect(rows[0].d).toBe(20000);
  });

  it("enforces per-customer limits and frees the use when an order is cancelled", async () => {
    await coupon(`insert into public.coupons (code, kind, value) values ('FLAT50', 'fixed', 5000)`);
    const first = await placeOrder(c, orderPayload({ coupon_code: "FLAT50" }));
    expect(first.grand_total).toBe(165000 - 5000 + 7000);
    await expect(placeOrder(c, orderPayload({ coupon_code: "FLAT50" }))).rejects.toThrow("coupon_invalid");
    await c.query("select public.set_order_status($1, 'cancelled')", [first.order_id]);
    const again = await placeOrder(c, orderPayload({ coupon_code: "FLAT50" }));
    expect(again.grand_total).toBe(165000 - 5000 + 7000);
  });

  it("supports free shipping, first-order and expiry rules", async () => {
    await coupon(
      `insert into public.coupons (code, kind, first_order_only) values ('SHIPFREE', 'free_shipping', true)`,
    );
    await coupon(
      `insert into public.coupons (code, kind, value, starts_at, ends_at) values ('OLD', 'fixed', 100, now() - interval '2 days', now() - interval '1 day')`,
    );
    const r = await placeOrder(c, orderPayload({ coupon_code: "SHIPFREE" }));
    expect(r.grand_total).toBe(165000);
    await expect(
      placeOrder(
        c,
        orderPayload({ coupon_code: "SHIPFREE", customer: { name: "Sample Buyer", phone: "01711000000" } }),
      ),
    ).rejects.toThrow("coupon_invalid");
    await expect(
      placeOrder(c, orderPayload({ coupon_code: "OLD", customer: { name: "New", phone: "01511000000" } })),
    ).rejects.toThrow("coupon_invalid");
  });
});

describe("flash sales", () => {
  it("uses the sale price within the window and quantity limit", async () => {
    await c.query(`with f as (insert into public.flash_sales (name, starts_at, ends_at) values ('Sample flash', now() - interval '1 hour', now() + interval '1 hour') returning id)
      insert into public.flash_sale_items (flash_sale_id, variant_id, sale_price, quantity_limit) select id, '${ids.kettle}', 140000, 1 from f`);
    const r = await placeOrder(c, orderPayload());
    expect(r.grand_total).toBe(140000 + 7000);
    const r2 = await placeOrder(c, orderPayload());
    expect(r2.grand_total).toBe(165000 + 7000);
  });
});
