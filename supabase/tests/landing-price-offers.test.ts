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
});
