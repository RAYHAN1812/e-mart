import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { connect, createUser, ids } from "./helpers";

// Ten days in March 2025 with known orders. Everything happens in one transaction that is rolled back at the end.
const FROM = "2025-03-01";
const TO = "2025-03-10";
const taka = (n: number) => n * 100;

let c: Client;
let customer: string;
const staff: Record<string, string> = {};
const product: Record<string, string | null> = {};

async function ask<T = Record<string, unknown>>(who: string, sql: string, args: unknown[] = []) {
  await c.query("savepoint question");
  try {
    await c.query("select set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ sub: staff[who], role: "authenticated" }),
    ]);
    await c.query("set local role authenticated");
    return (await c.query(sql, args)).rows as T[];
  } finally {
    await c.query("rollback to savepoint question");
  }
}
const one = async (who: string, sql: string, args: unknown[] = []) =>
  // Numbers from the database come back as text or JSON numbers; the exact figure is what matters.
  JSON.parse(JSON.stringify((await ask<{ d: never }>(who, `select ${sql} as d`, args))[0].d));

type Order = {
  at: string;
  status: string;
  items: [name: string, quantity: number, price: number, discount?: number][];
  fee?: number;
  method?: string;
  zone?: string;
  confirmed?: string;
  delivered?: string;
  campaign?: Record<string, string>;
};

let count = 0;
async function order(o: Order): Promise<string> {
  const zone = (
    await c.query(
      "select id, min_days, max_days from public.delivery_zones order by (code = $1) desc, position limit 1",
      [o.zone ?? "dhaka_city"],
    )
  ).rows[0];
  const subtotal = o.items.reduce((sum, [, n, price]) => sum + n * taka(price), 0);
  const discount = o.items.reduce((sum, [, , , off = 0]) => sum + taka(off), 0);
  const fee = taka(o.fee ?? 0);
  const { rows } = await c.query(
    `insert into public.orders (number, customer_id, status, payment_method, customer_name, phone, division, district, area,
       address_line, delivery_zone_id, delivery_min_days, delivery_max_days, subtotal, discount_total, delivery_fee, grand_total,
       attribution, placed_at, confirmed_at, delivered_at)
     values ($1, $2, $3, $4, 'Report Buyer', '01711000099', 'Dhaka', 'Dhaka', 'dhanmondi', 'House 1', $5, $6, $7, $8, $9, $10, $11,
       $12, $13, $14, $15) returning id`,
    [
      `R${++count}`,
      customer,
      o.status,
      o.method ?? "cod",
      zone.id,
      1,
      2,
      subtotal,
      discount,
      fee,
      subtotal - discount + fee,
      o.campaign ?? {},
      o.at,
      o.confirmed ?? null,
      o.delivered ?? null,
    ],
  );
  for (const [name, quantity, price, off = 0] of o.items)
    await c.query(
      `insert into public.order_items (order_id, product_id, product_name, variant_title, sku, unit_price, quantity, line_total, discount_allocated)
       values ($1, $2, $3, 'Default', 'X', $4, $5, $6, $7)`,
      [rows[0].id, product[name] ?? null, name, taka(price), quantity, taka(price) * quantity, taka(off)],
    );
  return rows[0].id;
}

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  await c.query("begin");
  await c.query("truncate public.orders, public.checkout_drafts cascade");
  for (const [key, role] of Object.entries({
    owner: "super_admin",
    orders: "order_manager",
    marketing: "marketing_manager",
    support: "support_agent",
    shopper: undefined,
  }))
    staff[key] = await createUser(c, `report-${key}@example.com`, role);
  customer = (
    await c.query("insert into public.customers (full_name, phone) values ('Report Buyer', '01711000099') returning id")
  ).rows[0].id;
  product.Headphones = ids.headphonesProduct;
  product.Kettle = (
    await c.query("select product_id from public.product_variants where id = $1", [ids.kettle])
  ).rows[0].product_id;

  // The first and the last second of the period, in Bangladesh time.
  await order({
    at: "2025-03-01T00:00:00+06",
    status: "delivered",
    items: [["Headphones", 2, 1000]],
    fee: 60,
    confirmed: "2025-03-01T02:00:00+06",
    delivered: "2025-03-02T00:00:00+06",
  });
  const refunded = await order({
    at: "2025-03-01T23:59:59+06",
    status: "delivered",
    items: [["Kettle", 1, 1500, 100]],
    fee: 120,
    method: "bkash",
    confirmed: "2025-03-02T03:59:59+06",
    delivered: "2025-03-08T23:59:59+06",
  });
  await order({ at: "2025-03-02T00:00:00+06", status: "pending", items: [["Headphones", 1, 1000]], fee: 60 });
  await order({ at: "2025-03-05T12:00:00+06", status: "cancelled", items: [["Kettle", 3, 1500]], fee: 120 });
  await order({
    at: "2025-03-06T12:00:00+06",
    status: "returned",
    items: [["Headphones", 1, 1000]],
    fee: 60,
    delivered: "2025-03-07T12:00:00+06",
  });
  await order({ at: "2025-03-10T23:59:59+06", status: "shipped", items: [["Old lamp", 4, 250]] });
  // One second too early and one second too late.
  await order({ at: "2025-02-28T23:59:59+06", status: "delivered", items: [["Headphones", 1, 999]] });
  await order({ at: "2025-03-11T00:00:00+06", status: "delivered", items: [["Headphones", 1, 888]] });

  await c.query(
    "insert into public.refunds (order_id, amount, reason, status) values ($1, 50000, 'Damaged', 'completed'), ($1, 20000, 'Asked', 'requested')",
    [refunded],
  );
});
afterAll(async () => {
  await c.query("rollback");
  await c.end();
});

const summary = (who = "owner", from = FROM, to = TO) =>
  one(who, "public.report_summary($1::date, $2::date)", [from, to]);

describe("report_summary", () => {
  it("counts each order once, by status, from midnight to midnight in Bangladesh", async () => {
    const r = await summary();
    expect(r.statuses).toEqual({
      delivered: { orders: 2, value: taka(3580) },
      pending: { orders: 1, value: taka(1060) },
      cancelled: { orders: 1, value: taka(4620) },
      returned: { orders: 1, value: taka(1060) },
      shipped: { orders: 1, value: taka(1000) },
    });
    expect(r.days).toHaveLength(10);
    expect(r.days.filter((d: { orders: number }) => d.orders)).toEqual([
      { day: "2025-03-01", orders: 2, sales: taka(3580), delivered: taka(3580) },
      { day: "2025-03-02", orders: 1, sales: taka(1060), delivered: 0 },
      { day: "2025-03-05", orders: 1, sales: 0, delivered: 0 },
      { day: "2025-03-06", orders: 1, sales: 0, delivered: 0 },
      { day: "2025-03-10", orders: 1, sales: taka(1000), delivered: 0 },
    ]);
  });

  it("takes off only money that was really paid back, and keeps delivery charges apart", async () => {
    const r = await summary();
    expect(r.refunded).toBe(taka(500));
    expect(r.delivery_charges).toBe(taka(180));
    expect(r.methods).toEqual([
      { method: "cod", orders: 5, sales: taka(4120) },
      { method: "bkash", orders: 1, sales: taka(1520) },
    ]);
  });

  it("measures delivery only on orders that arrived and stayed delivered", async () => {
    const r = await summary();
    expect(r.speed).toEqual({ confirm_hours: 3, arrived: 2, in_time: 1, days_to_arrive: 4 });
    expect(r.zones).toHaveLength(1);
    expect(r.zones[0]).toMatchObject({
      orders: 6,
      delivered: 2,
      returned: 1,
      arrived: 2,
      in_time: 1,
      days_to_arrive: 4,
    });
  });

  it("counts unfinished checkouts and history checks once each", async () => {
    const draft = (status: string, at: string, held: string | null, verification: unknown = null) =>
      c.query(
        `insert into public.checkout_drafts (session_key, status, subtotal, created_at, held_at, verification)
         values (gen_random_uuid(), $1, 70000, $2, $3, $4)`,
        [status, at, held, verification && JSON.stringify(verification)],
      );
    await c.query("savepoint checks");
    const noon = "2025-03-03T12:00:00+06";
    await draft("open", noon, null);
    await draft("open", noon, null);
    await draft("recovered", noon, null);
    await draft("dismissed", noon, null);
    await draft("converted", noon, null);
    await draft("open", "2025-02-20T12:00:00+06", null);
    const down = { decision: "hold", steadfast: { state: "unavailable" }, fraudchecker: { state: "ok" } };
    await draft("held", noon, noon, down);
    await draft("approved", noon, noon, { decision: "hold" });
    await draft("rejected", noon, noon, { decision: "hold" });
    const { rows } = await c.query("select id, status from public.orders where number in ('R1', 'R4') order by number");
    await c.query(
      `insert into public.order_verifications (order_id, verification, created_at)
       values ($1, '{"decision":"pass","fraudchecker":{"state":"unavailable"}}', $3), ($2, '{"decision":"hold"}', $3)`,
      [rows[0].id, rows[1].id, noon],
    );
    const r = await summary();
    expect(r.unfinished).toEqual({ open: 2, open_value: taka(1400), recovered: 1, dismissed: 1 });
    expect(r.checks).toEqual({
      passed: 1,
      waiting: 1,
      approved: 1,
      rejected: 1,
      steadfast_down: 1,
      fraudchecker_down: 1,
      results: { pass: { orders: 1, delivered: 1, lost: 0 }, hold: { orders: 1, delivered: 0, lost: 1 } },
    });
    // The checks are only for staff who handle orders.
    expect((await summary("orders")).checks.passed).toBe(1);
    expect((await summary("marketing")).checks).toBeNull();
    await c.query("rollback to savepoint checks");
  });

  it("gives zeros for a period without orders", async () => {
    const r = await summary("owner", "2024-01-01", "2024-01-03");
    expect(r).toMatchObject({ statuses: {}, delivery_charges: 0, refunded: 0, methods: [], zones: [] });
    expect(r.days.map((d: { orders: number }) => d.orders)).toEqual([0, 0, 0]);
    expect(r.speed).toEqual({ confirm_hours: null, arrived: 0, in_time: 0, days_to_arrive: null });
  });

  it("refuses staff without report access and periods that make no sense", async () => {
    await expect(summary("support")).rejects.toMatchObject({ code: "42501" });
    await expect(summary("shopper")).rejects.toMatchObject({ code: "42501" });
    await expect(summary("owner", TO, FROM)).rejects.toMatchObject({ code: "22023" });
    await expect(summary("owner", "2020-01-01", TO)).rejects.toMatchObject({ code: "22023" });
  });
});

describe("report_products", () => {
  const products = (search: string | null = null, sort = "sales", limit = 25, offset = 0, who = "owner") =>
    one(who, "public.report_products($1::date, $2::date, $3, $4, $5, $6)", [FROM, TO, search, sort, limit, offset]);

  it("adds up pieces and money per product, without cancelled or returned pieces and after discounts", async () => {
    const { rows, total, unsold } = await products();
    const kettle = rows.find((r: { id: string }) => r.id === product.Kettle);
    const headphones = rows.find((r: { id: string }) => r.id === product.Headphones);
    expect(headphones).toMatchObject({ orders: 2, pieces: 3, sales: taka(3000), delivered: 2, revenue: taka(2000) });
    expect(headphones).toMatchObject({ cancelled: 0, returned: 1, place: 1 });
    expect(kettle).toMatchObject({ orders: 1, pieces: 1, sales: taka(1400), delivered: 1, revenue: taka(1400) });
    expect(kettle).toMatchObject({ cancelled: 3, returned: 0, place: 2 });
    expect(rows[2]).toMatchObject({ id: null, name: "Old lamp", status: "deleted", pieces: 4, sales: taka(1000) });
    // Active products nobody ordered are listed too, so a slow seller can be found.
    expect(unsold).toBe(total - 3);
    expect(unsold).toBeGreaterThan(0);
  });

  it("sorts, searches and pages", async () => {
    expect((await products(null, "pieces")).rows[0].name).toBe("Old lamp");
    expect((await products(null, "returned")).rows[0].id).toBe(product.Headphones);
    expect((await products(null, "least")).rows[0].pieces).toBe(0);
    const found = await products("OLD LA");
    expect([found.total, found.rows.length]).toEqual([1, 1]);
    expect((await products("%")).total).toBe(0);
    const second = await products(null, "sales", 1, 1);
    expect(second.rows).toHaveLength(1);
    expect(second.rows[0]).toMatchObject({ id: product.Kettle, place: 2 });
  });

  it("is only for staff with report access", async () => {
    await expect(products(null, "sales", 25, 0, "support")).rejects.toMatchObject({ code: "42501" });
    expect((await products(null, "sales", 25, 0, "marketing")).total).toBeGreaterThan(0);
  });
});

describe("report_couriers", () => {
  it("groups parcels by courier and status, by booking day", async () => {
    await c.query("savepoint parcels");
    const { rows } = await c.query("select id, number from public.orders order by number");
    const id = (n: string) => rows.find((r) => r.number === n).id;
    await c.query(
      `insert into public.shipments (order_id, courier, status, cod_amount, booked_at, updated_at) values
         ($1, 'steadfast', 'delivered', 206000, '2025-03-01T06:00:00+06', '2025-03-02T06:00:00+06'),
         ($2, 'steadfast', 'delivered', 152000, '2025-03-02T23:59:59+06', '2025-03-08T06:00:00+06'),
         ($3, 'pathao', 'in-transit', 100000, '2025-03-11T00:00:00+06', '2025-03-11T06:00:00+06')`,
      [id("R1"), id("R2"), id("R6")],
    );
    const parcels = (who: string, from: string | null, to: string | null) =>
      ask(
        who,
        "select courier, status, parcels::int, cod_value::int, timed::int, delivery_hours::float from public.report_couriers($1, $2)",
        [from, to],
      );
    expect(await parcels("support", FROM, TO)).toEqual([
      { courier: "steadfast", status: "delivered", parcels: 2, cod_value: 358000, timed: 2, delivery_hours: 18 + 144 },
    ]);
    expect(await parcels("owner", null, null)).toHaveLength(2);
    await expect(parcels("shopper", FROM, TO)).rejects.toMatchObject({ code: "42501" });
    await c.query("rollback to savepoint parcels");
  });
});

describe("the older reports use the same meaning", () => {
  it("campaign report: Bangladesh days, and returned orders are not money", async () => {
    await c.query("savepoint campaigns");
    const campaign = { utm_source: "facebook", utm_campaign: "eid" };
    await order({ at: "2025-03-01T00:00:00+06", status: "delivered", items: [["Kettle", 1, 1500]], campaign });
    await order({ at: "2025-03-10T23:59:59+06", status: "returned", items: [["Kettle", 1, 1500]], campaign });
    await order({ at: "2025-03-11T00:00:00+06", status: "delivered", items: [["Kettle", 1, 1500]], campaign });
    const rows = await ask("marketing", "select * from public.admin_campaign_report($1, $2)", [FROM, TO]);
    expect(rows.find((r) => r.campaign === "eid")).toMatchObject({ orders: "2", delivered: "1", revenue: "150000" });
    await c.query("rollback to savepoint campaigns");
  });

  it("dashboard: sales leave out cancelled, returned and refunded orders; revenue is delivered minus refunds", async () => {
    await c.query("savepoint dashboard");
    const now = new Date().toISOString();
    await order({ at: now, status: "pending", items: [["Kettle", 1, 1500]], fee: 60 });
    await order({ at: now, status: "returned", items: [["Kettle", 1, 1500]], fee: 60 });
    await order({ at: now, status: "cancelled", items: [["Kettle", 1, 1500]], fee: 60 });
    const paidBack = await order({ at: now, status: "delivered", items: [["Headphones", 2, 1000]], fee: 60 });
    await c.query(
      "insert into public.refunds (order_id, amount, reason, status) values ($1, 6000, 'Late', 'completed')",
      [paidBack],
    );
    const d = await one("owner", "public.admin_dashboard(7)");
    expect(d.today).toEqual({ orders: 4, revenue: taka(1560 + 2060) });
    expect(d.period).toEqual({
      orders: 4,
      sale_orders: 2,
      revenue: taka(1560 + 2060),
      delivered: 1,
      delivered_value: taka(2000),
      cancelled: 2,
    });
    expect(d.series).toHaveLength(7);
    expect(d.series[6]).toMatchObject({ orders: 4, revenue: taka(3620) });
    expect(d.top_products.map((p: { units: number; revenue: number }) => [p.units, p.revenue])).toEqual([
      [2, taka(2000)],
      [1, taka(1500)],
    ]);
    const support = await one("support", "public.admin_dashboard(7)");
    expect([support.today.revenue, support.period.revenue, support.period.delivered_value]).toEqual([null, null, null]);
    expect(support.series[6].revenue).toBeNull();

    const t = await one("owner", "public.admin_dashboard_totals()");
    // 12 orders by now, each in exactly one group.
    expect(t.orders).toBe(12);
    expect(t.pending + t.confirmed + t.on_the_way + t.completed + t.cancelled + t.other).toBe(12);
    expect(t).toMatchObject({ pending: 2, on_the_way: 1, completed: 5, cancelled: 2, other: 2, today_orders: 4 });
    expect(t.today_sales).toBe(taka(3620));
    expect(t.total_delivered).toBe(taka(3580 + 999 + 888 + 2060 - 500 - 60));
    const s = await one("support", "public.admin_dashboard_totals()");
    expect([s.total_sales, s.today_sales, s.total_delivered, s.held]).toEqual([null, null, null, null]);
    await c.query("rollback to savepoint dashboard");
  });
});
