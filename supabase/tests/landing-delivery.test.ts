import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, ids, orderPayload, placeOrder } from "./helpers";

let c: Client;
const KETTLE_PRODUCT = "00000000-0000-4000-c000-000000000002";
const DHAKA = ["Dhaka", "dhanmondi"];
const FAR = ["Rajshahi", ""];
type Q = {
  subtotal: number;
  delivery_fee: number;
  delivery_base_fee: number;
  delivery_surcharge: number;
  total: number;
};

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  for (const [slug, live, delivery] of [
    ["own", true, { custom: true, inside: 4500, outside: 0 }],
    ["half", true, { custom: true, inside: null, outside: 9900 }],
    ["off", true, { custom: false, inside: 0, outside: 0 }],
    ["draft", false, { custom: true, inside: 0, outside: 0 }],
    ["broken", true, { custom: true, inside: -5, outside: "free" }],
  ])
    await c.query(
      `insert into public.landing_pages (product_id, slug, title, headline, is_published, config)
       values ($1, $2, 'Delivery', 'Delivery', $3, $4::jsonb)`,
      [KETTLE_PRODUCT, slug, live, JSON.stringify({ delivery })],
    );
});
afterAll(async () => c?.end());

const kettle = (landing?: string, quantity = 1) => ({
  variant_id: ids.kettle,
  quantity,
  ...(landing ? { landing } : {}),
});
const quote = (items: unknown[], [district, area] = DHAKA) =>
  as(c, { role: "service_role" }, async () => {
    const { rows } = await c.query("select public.compute_quote($1::jsonb, $2, $3, null) as q", [
      JSON.stringify(items),
      district,
      area,
    ]);
    const q = rows[0].q as Q;
    expect(q.total).toBe(q.subtotal + q.delivery_fee);
    expect(q.delivery_fee).toBe(q.delivery_base_fee + q.delivery_surcharge);
    return q.delivery_fee;
  });

describe("delivery charges of a landing page", () => {
  it("are charged as staff wrote them, also when that is nothing", async () => {
    expect(await quote([kettle("own")])).toBe(4500);
    expect(await quote([kettle("own")], FAR)).toBe(0);
  });

  it("leave the shop's own charge where the page has none, is off, is not published or can't be read", async () => {
    const shop = [await quote([kettle()]), await quote([kettle()], FAR)];
    expect(shop[1]).toBeGreaterThan(0);
    expect(await quote([kettle("half")])).toBe(shop[0]);
    expect(await quote([kettle("half")], FAR)).toBe(9900);
    for (const page of ["off", "draft", "broken", "no-such-page"])
      expect([await quote([kettle(page)]), await quote([kettle(page)], FAR)], page).toEqual(shop);
  });

  it("can't be borrowed for another product or a mixed order", async () => {
    const other = Object.values(ids).find((v) => v !== ids.kettle)!;
    const { rows } = await c.query(
      "select id from public.product_variants where product_id <> $1 and is_active limit 1",
      [KETTLE_PRODUCT],
    );
    const id = rows[0]?.id ?? other;
    const far = await quote([{ variant_id: id, quantity: 1 }], FAR);
    expect(await quote([{ variant_id: id, quantity: 1, landing: "own" }], FAR)).toBe(far);
    expect(await quote([kettle("own"), { variant_id: id, quantity: 1 }], FAR)).toBeGreaterThan(0);
  });

  it("keep an offer that makes delivery free", async () => {
    await c.query("update public.products set free_delivery_min_qty = 2 where id = $1", [KETTLE_PRODUCT]);
    expect(await quote([kettle("own", 2)])).toBe(0);
    expect(await quote([kettle("own", 1)])).toBe(4500);
    await c.query("update public.products set free_delivery_min_qty = null where id = $1", [KETTLE_PRODUCT]);
  });

  it("are what the saved order costs", async () => {
    const order = await placeOrder(c, orderPayload({ items: [kettle("own")] }));
    const { rows } = await c.query("select subtotal, delivery_fee, grand_total from public.orders where id = $1", [
      order.order_id,
    ]);
    expect(Number(rows[0].delivery_fee)).toBe(4500);
    expect(Number(rows[0].grand_total)).toBe(Number(rows[0].subtotal) + 4500);
  });
});
