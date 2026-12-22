import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { as, connect, ids, orderPayload, placeOrder } from "./helpers";

let c: Client;
const KETTLE_PRODUCT = "00000000-0000-4000-c000-000000000002";
type Q = {
  subtotal: number;
  total: number;
  lines: { unit_price: number; regular_price: number; landing_price_applied: boolean }[];
};

beforeEach(async () => {
  await c?.end();
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
});
afterAll(async () => c?.end());

async function page(over: { slug?: string; published?: boolean; product?: string; offers?: unknown[] } = {}) {
  await c.query(
    `insert into public.landing_pages (product_id, slug, title, headline, is_published, config)
     values ($1, $2, 'Offer page', 'Offer headline', $3, $4::jsonb)`,
    [
      over.product ?? KETTLE_PRODUCT,
      over.slug ?? "kettle-offer",
      over.published ?? true,
      JSON.stringify({ offers: { items: over.offers ?? [{ variant_id: ids.kettle, price: 120000 }] } }),
    ],
  );
}
const quote = (items: unknown) =>
  as(c, { role: "service_role" }, async () => {
    const { rows } = await c.query("select public.compute_quote($1::jsonb, 'Dhaka', 'dhanmondi', null) as q", [
      JSON.stringify(items),
    ]);
    return rows[0].q as Q;
  });
const price = async () =>
  Number((await c.query("select price from public.product_variants where id = $1", [ids.kettle])).rows[0].price);

describe("landing promotional prices", () => {
  it("leave normal pricing unchanged when the item names no landing page", async () => {
    await page();
    const q = await quote([{ variant_id: ids.kettle, quantity: 2 }]);
    expect(q.lines[0]!.unit_price).toBe(165000);
    expect(q.lines[0]!.landing_price_applied).toBe(false);
  });

  it("apply the promotional price for a published landing page of the same product, and never change the store price", async () => {
    await page();
    const q = await quote([{ variant_id: ids.kettle, quantity: 2, landing: "kettle-offer" }]);
    expect(q.lines[0]).toMatchObject({ unit_price: 120000, regular_price: 165000, landing_price_applied: true });
    expect(q.subtotal).toBe(240000);
    expect(await price()).toBe(165000);
  });

  it("ignore an unpublished page, an unknown page, another product's page and a disabled offer", async () => {
    await page({ slug: "draft-offer", published: false });
    await page({ slug: "other-product", product: ids.headphonesProduct });
    await page({ slug: "off-offer", offers: [{ variant_id: ids.kettle, price: 100000, enabled: false }] });
    for (const landing of ["draft-offer", "nope", "other-product", "off-offer"]) {
      const q = await quote([{ variant_id: ids.kettle, quantity: 1, landing }]);
      expect(q.lines[0]!.unit_price).toBe(165000);
    }
  });

  it("never charge more than the normal price, and reject nonsense prices", async () => {
    await page({ slug: "high", offers: [{ variant_id: ids.kettle, price: 999999 }] });
    await page({ slug: "zero", offers: [{ variant_id: ids.kettle, price: 0 }] });
    await page({ slug: "text", offers: [{ variant_id: ids.kettle, price: "free" }] });
    for (const landing of ["high", "zero", "text"]) {
      expect((await quote([{ variant_id: ids.kettle, quantity: 1, landing }])).lines[0]!.unit_price).toBe(165000);
    }
  });

  it("charge the promotional price when the order is placed, and refuse a total that does not match", async () => {
    await page();
    const items = [{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }];
    const q = await quote(items);
    await expect(placeOrder(c, orderPayload({ items, expected_total: q.total + 1000 }))).rejects.toThrow(
      /total_changed/,
    );
    const o = await placeOrder(c, orderPayload({ items, expected_total: q.total }));
    const { rows } = await c.query("select unit_price from public.order_items where order_id = $1", [o.order_id]);
    expect(Number(rows[0].unit_price)).toBe(120000);
    expect(await price()).toBe(165000);
  });

  it("an order claiming a landing page cannot underpay: the quote it must match is always the database's", async () => {
    await page();
    const items = [{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }];
    await expect(placeOrder(c, orderPayload({ items, expected_total: 100 }))).rejects.toThrow(/total_changed/);
  });

  it("discount coupons apply to the landing price, never to the store price", async () => {
    await page();
    await c.query(
      `insert into public.coupons (code, kind, value) values ('FLAT50', 'fixed', 5000), ('TEN', 'percent', 10)`,
    );
    const flat = await placeOrder(
      c,
      orderPayload({
        coupon_code: "FLAT50",
        items: [{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }],
      }),
    );
    expect(flat.grand_total).toBe(120000 - 5000 + 7000);
    const pct = await placeOrder(
      c,
      orderPayload({
        coupon_code: "TEN",
        customer: { name: "Other Buyer", phone: "01711000001" },
        items: [{ variant_id: ids.kettle, quantity: 2, landing: "kettle-offer" }],
      }),
    );
    expect(pct.grand_total).toBe(240000 - 24000); // over the free-delivery threshold, so no delivery fee
    expect(await price()).toBe(165000);
  });

  it("with a flash sale running, the lower of the two prices wins and the flash sale is only used when it wins", async () => {
    await c.query(`with f as (insert into public.flash_sales (name, starts_at, ends_at) values ('Flash', now() - interval '1 hour', now() + interval '1 hour') returning id)
      insert into public.flash_sale_items (flash_sale_id, variant_id, sale_price, quantity_limit) select id, '${ids.kettle}', 140000, 5 from f`);
    await page(); // landing 120000 is lower than flash 140000
    const low = await quote([{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }]);
    expect(low.lines[0]).toMatchObject({ unit_price: 120000, landing_price_applied: true });
    const o = await placeOrder(
      c,
      orderPayload({ items: [{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }] }),
    );
    expect(o.grand_total).toBe(120000 + 7000);
    const sold = await c.query("select sold_quantity from public.flash_sale_items where variant_id = $1", [ids.kettle]);
    expect(Number(sold.rows[0].sold_quantity)).toBe(0); // the flash sale stock was not used

    await c.query("delete from public.landing_pages");
    await page({ offers: [{ variant_id: ids.kettle, price: 150000 }] }); // landing 150000 is higher than flash 140000
    const high = await quote([{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }]);
    expect(high.lines[0]).toMatchObject({ unit_price: 140000, landing_price_applied: false });
    const sale = await placeOrder(
      c,
      orderPayload({
        customer: { name: "Flash Buyer", phone: "01711000002" },
        items: [{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }],
      }),
    );
    expect(sale.grand_total).toBe(140000 + 7000);
    const used = await c.query("select sold_quantity from public.flash_sale_items where variant_id = $1", [ids.kettle]);
    expect(Number(used.rows[0].sold_quantity)).toBe(1);
  });

  it("ignore a price below cost or below 10% of the store price, and accept one at the floor", async () => {
    const at = async (p: number) => {
      await c.query("delete from public.landing_pages");
      await page({ offers: [{ variant_id: ids.kettle, price: p }] });
      return (await quote([{ variant_id: ids.kettle, quantity: 1, landing: "kettle-offer" }])).lines[0]!;
    };
    expect((await at(109999)).unit_price).toBe(165000); // cost price is 110000
    expect((await at(16500)).unit_price).toBe(165000); // above 10% but below cost
    expect((await at(110000)).unit_price).toBe(110000); // exactly the cost price
    await c.query("update public.product_variants set cost_price = null where id = $1", [ids.kettle]);
    expect((await at(16499)).unit_price).toBe(165000); // below 10% of 165000
    expect((await at(16500)).unit_price).toBe(16500); // exactly 10%
  });

  it("scale with quantity and apply per option of a package", async () => {
    await c.query(
      `insert into public.product_variants (product_id, sku, title, price) values ($1, 'KETTLE-PACK2', 'Pack of 2', 300000)`,
      [KETTLE_PRODUCT],
    );
    const pack = (await c.query("select id from public.product_variants where sku = 'KETTLE-PACK2'")).rows[0]
      .id as string;
    await page({
      offers: [
        { variant_id: ids.kettle, price: 120000 },
        { variant_id: pack, price: 220000 },
      ],
    });
    const q = await quote([
      { variant_id: ids.kettle, quantity: 3, landing: "kettle-offer" },
      { variant_id: pack, quantity: 2, landing: "kettle-offer" },
    ]);
    expect(q.lines.map((l) => l.unit_price)).toEqual([120000, 220000]);
    expect(q.subtotal).toBe(3 * 120000 + 2 * 220000);
    const only = await quote([{ variant_id: pack, quantity: 1 }]);
    expect(only.lines[0]!.unit_price).toBe(300000);
  });
});
