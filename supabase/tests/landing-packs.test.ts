import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, ids, orderPayload, placeOrder } from "./helpers";

let c: Client;
const KETTLE_PRODUCT = "00000000-0000-4000-c000-000000000002";
type Q = {
  subtotal: number;
  lines: { unit_price: number; line_total: number; quantity: number; variant_title: string; pack: string | null }[];
  errors: { code: string }[];
};
const packs = [
  { id: "three", label: "Family pack", quantity: 3, price: 79900, enabled: true },
  { id: "dear", label: "Gift box", quantity: 1, price: 999900, enabled: true, variant_id: ids.kettle },
  { id: "hidden", label: "Old", quantity: 2, price: 50000, enabled: false },
  { id: "unfinished", label: "Later", quantity: 2, price: null, enabled: true },
];

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  for (const [slug, live, mode] of [
    ["kettle-packs", true, "pax"],
    ["kettle-draft", false, "pax"],
    ["kettle-single", true, "regular"],
  ])
    await c.query(
      `insert into public.landing_pages (product_id, slug, title, headline, is_published, config)
       values ($1, $2, 'Packs', 'Packs', $3, $4::jsonb)`,
      [KETTLE_PRODUCT, slug, live, JSON.stringify({ pricing: { mode, tiers: packs } })],
    );
});
afterAll(async () => c?.end());

const item = (pack: string, quantity: number, more = {}) => ({
  variant_id: ids.kettle,
  quantity,
  landing: "kettle-packs",
  pack,
  ...more,
});
const quote = (...items: unknown[]) =>
  as(c, { role: "service_role" }, async () => {
    const { rows } = await c.query("select public.compute_quote($1::jsonb, 'Dhaka', 'dhanmondi', null) as q", [
      JSON.stringify(items),
    ]);
    return rows[0].q as Q;
  });
const codes = async (...items: unknown[]) => (await quote(...items)).errors.map((e) => e.code);

describe("landing page packs at checkout", () => {
  it("cost exactly what staff wrote, also when it doesn't divide evenly or is above the shop price", async () => {
    const q = await quote(item("three", 3));
    expect(q.errors).toEqual([]);
    expect(q.lines[0]).toMatchObject({
      line_total: 79900,
      unit_price: 26633,
      quantity: 3,
      variant_title: "Family pack",
      pack: "three",
    });
    expect(q.subtotal).toBe(79900);
    expect((await quote(item("dear", 1))).subtotal).toBe(999900);
  });

  it("refuse every pack or quantity the page doesn't offer", async () => {
    for (const bad of [
      item("three", 9),
      item("three", 1),
      item("hidden", 2),
      item("unfinished", 2),
      item("made-up", 3),
      item("three", 3, { landing: "kettle-draft" }),
      item("three", 3, { landing: "kettle-single" }),
      item("three", 3, { landing: undefined }),
      item("three", 3, { variant_id: ids.headphones }),
    ])
      expect(await codes(bad), JSON.stringify(bad)).toEqual(["pack_changed"]);
    // More pieces slipped in next to the pack.
    expect(await codes(item("three", 3), { variant_id: ids.kettle, quantity: 5 })).toEqual(["pack_changed"]);
  });

  it("ignore a price sent by the browser, and save the pack with the order", async () => {
    const before = (await c.query("select price from public.product_variants where id = $1", [ids.kettle])).rows[0];
    const r = await placeOrder(
      c,
      orderPayload({ items: [item("three", 3, { price: 1, unit_price: 1, line_total: 1 })] }),
    );
    const { rows } = await c.query(
      `select variant_title, quantity, unit_price::int, line_total::int, variant_id from public.order_items where order_id = $1`,
      [r.order_id],
    );
    expect(rows).toEqual([
      { variant_title: "Family pack", quantity: 3, unit_price: 26633, line_total: 79900, variant_id: ids.kettle },
    ]);
    expect((await c.query("select price from public.product_variants where id = $1", [ids.kettle])).rows[0]).toEqual(
      before,
    );
  });

  it("leave placed orders alone when the pack is deleted", async () => {
    await c.query(
      `update public.landing_pages set config = '{"pricing":{"mode":"pax","tiers":[]}}' where slug = 'kettle-packs'`,
    );
    expect(await codes(item("three", 3))).toEqual(["pack_changed"]);
    expect(
      (await c.query("select count(*)::int n from public.order_items where variant_title = 'Family pack'")).rows[0].n,
    ).toBe(1);
  });
});
