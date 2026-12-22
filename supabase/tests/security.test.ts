import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, ids, orderPayload, placeOrder, type Actor } from "./helpers";

/** Rules every later change has to keep: these read the whole database, so a new table or function is covered too. */
let c: Client;
const u: Record<string, string> = {};
let order: { order_id: string; number: string };
const NOBODY = "00000000-0000-4000-8000-00000000dead";

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  u.customer = await createUser(c, "customer@example.com");
  u.other = await createUser(c, "other@example.com");
  u.owner = await createUser(c, "owner@example.com", "super_admin");
  u.products = await createUser(c, "products@example.com", "product_manager");
  u.marketing = await createUser(c, "marketing@example.com", "marketing_manager");
  u.support = await createUser(c, "support@example.com", "support_agent");
  order = await placeOrder(c, orderPayload({ user_id: u.other }));
});
afterAll(async () => c?.end());

const anon: Actor = { role: "anon" };
const user = (k: string): Actor => ({ role: "authenticated", userId: u[k] });
const list = async (sql: string) => (await c.query(sql)).rows.map((r) => r.x as string);
const run = (who: Actor, sql: string, args: unknown[] = []) => as(c, who, () => c.query(sql, args));
/** How many rows it read or changed, or the error code. */
const touched = (who: Actor, sql: string, args: unknown[] = []) =>
  run(who, sql, args).then(
    (r) => r.rowCount,
    (e: { code: string }) => e.code,
  );

describe("every table and function", () => {
  it("has row level security on", async () => {
    expect(
      await list(`select c.relname x from pg_class c where c.relnamespace = 'public'::regnamespace
                  and c.relkind in ('r', 'p') and not c.relrowsecurity`),
    ).toEqual([]);
  });

  it("views follow the reader's own rights", async () => {
    expect(
      await list(`select c.relname x from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'v'
                  and not coalesce(c.reloptions::text ~ 'security_invoker=(true|on)', false)`),
    ).toEqual([]);
  });

  it("access rules check a permission once per query, not once per row", async () => {
    // Written as (select has_permission('...')) the answer is reused; without the select, big lists become very slow.
    const call = "(has_permission\\([^()]*\\)|(is_staff|staff_role_rank|my_customer_id|auth\\.uid)\\(\\))";
    expect(
      await list(`select tablename || ': ' || policyname x from pg_policies where schemaname = 'public'
                  and regexp_replace(concat(qual, ' ', with_check), 'SELECT ${call}', '', 'g') ~ '${call}'`),
    ).toEqual([]);
  });

  it("that rewrite can be undone and repeated without changing any rule", async () => {
    const file = readFileSync("supabase/migrations/20261224000300_quicker_access_rules.sql", "utf8");
    const rules = () =>
      list(`select concat_ws(' | ', tablename, policyname, cmd, permissive, roles, qual, with_check) x
            from pg_policies where schemaname = 'public' order by 1`);
    const before = await rules();
    await c.query("begin");
    try {
      await c.query(file);
      expect(await rules()).toEqual(before);
      await c.query(file.replace("wrap constant boolean := true", "wrap constant boolean := false"));
      const plain = await rules();
      expect(
        plain.filter((r) => /SELECT (has_permission|is_staff|staff_role_rank|my_customer_id|auth\.uid)/.test(r)),
      ).toEqual([]);
      expect(plain).not.toEqual(before);
      await c.query(file);
      expect(await rules()).toEqual(before);
    } finally {
      await c.query("rollback");
    }
  });

  it("functions with extra rights always name their schema", async () => {
    expect(
      await list(`select p.oid::regprocedure::text x from pg_proc p where p.pronamespace = 'public'::regnamespace
                  and p.prosecdef and not coalesce(p.proconfig::text ~ 'search_path=', false)`),
    ).toEqual([]);
  });

  it("visitors can call only these functions with extra rights", async () => {
    expect(
      await list(`select p.proname x from pg_proc p where p.pronamespace = 'public'::regnamespace and p.prosecdef
                  and p.prorettype <> 'trigger'::regtype and has_function_privilege('anon', p.oid, 'execute')
                  order by 1`),
    ).toEqual([
      "bought_together_ids",
      "can_read_order",
      "has_permission",
      "is_staff",
      "my_customer_id",
      "product_is_public",
      "resolve_delivery_zone",
      "staff_role_rank",
      "trending_product_ids",
    ]);
  });

  it("no visitor or account can empty a table", async () => {
    expect(
      await list(`select c.relname || ' ' || r.role x from pg_class c, (values ('anon'), ('authenticated')) r(role)
                  where c.relnamespace = 'public'::regnamespace and c.relkind in ('r', 'p')
                  and has_table_privilege(r.role, c.oid, 'truncate')`),
    ).toEqual([]);
  });
});

describe("staff functions", () => {
  // One call of every function an account may call that is meant for staff. A new one fails the test below until it is here.
  const calls: Record<string, [string, unknown[]]> = {
    adjust_stock: ["select public.adjust_stock($1, 1, 'adjustment', 'x', null)", [ids.kettle]],
    admin_campaign_report: ["select * from public.admin_campaign_report('2026-01-01', '2026-12-31')", []],
    admin_dashboard: ["select public.admin_dashboard(7)", []],
    admin_dashboard_totals: ["select public.admin_dashboard_totals()", []],
    admin_find_user: ["select * from public.admin_find_user('owner@example.com')", []],
    admin_save_product: ["select public.admin_save_product('{}'::jsonb)", []],
    admin_staff_list: ["select * from public.admin_staff_list()", []],
    complete_refund: ["select public.complete_refund($1, null)", [NOBODY]],
    next_purchase_order_number: ["select public.next_purchase_order_number()", []],
    publish_landing_page: ["select public.publish_landing_page($1, null, null, null)", [NOBODY]],
    receive_purchase_order: ["select public.receive_purchase_order($1)", [NOBODY]],
    report_couriers: ["select * from public.report_couriers()", []],
    report_products: ["select public.report_products('2026-12-01', '2026-12-31')", []],
    report_summary: ["select public.report_summary('2026-12-01', '2026-12-31')", []],
    set_order_status: ["select public.set_order_status($1, 'cancelled', null)", [NOBODY]],
    unpublish_landing_page: ["select public.unpublish_landing_page($1)", [NOBODY]],
    variant_costs: ["select * from public.variant_costs(array[$1]::uuid[])", [ids.kettle]],
  };
  /** Safe for any account: about the caller, or public shop data. */
  const open = [
    "bought_together_ids",
    "can_read_order",
    "has_permission",
    "is_staff",
    "my_customer_id",
    "my_staff_context",
    "product_is_public",
    "resolve_delivery_zone",
    "staff_role_rank",
    "trending_product_ids",
  ];

  it("are all covered here", async () => {
    expect(
      await list(`select distinct p.proname x from pg_proc p where p.pronamespace = 'public'::regnamespace
                  and p.prosecdef and p.prorettype <> 'trigger'::regtype
                  and has_function_privilege('authenticated', p.oid, 'execute') order by 1`),
    ).toEqual([...Object.keys(calls), ...open].sort());
  });

  it.each(Object.entries(calls))("%s refuses a shopper's account", async (name, [sql, args]) => {
    // These answer with nothing instead of an error.
    if (["variant_costs", "admin_staff_list", "admin_find_user"].includes(name)) {
      const { rows } = await run(user("customer"), sql, args);
      return expect(rows.filter((r) => Object.values(r).some((v) => v !== null))).toEqual([]);
    }
    await expect(run(user("customer"), sql, args)).rejects.toMatchObject({ code: "42501" });
  });
});

describe("one shopper's data", () => {
  it("can't be read or changed by another account or a visitor", async () => {
    for (const who of [user("customer"), anon]) {
      for (const table of ["orders", "order_items", "order_status_history", "shipments", "customers", "audit_logs"])
        expect([0, "42501"], table).toContain(await touched(who, `select 1 from public.${table}`));
      expect([0, "42501"]).toContain(
        await touched(who, "update public.orders set grand_total = 100 where id = $1", [order.order_id]),
      );
    }
    await expect(
      run(user("customer"), "insert into public.audit_logs (action, table_name) values ('INSERT', 'x')"),
    ).rejects.toMatchObject({ code: "42501" });
  });

  it("an account can't make itself staff or give itself a permission", async () => {
    const role = (await c.query("select id from public.roles where key = 'super_admin'")).rows[0].id;
    const own = (await c.query("select id from public.roles where key = 'support_agent'")).rows[0].id;
    const tries: [string, string, unknown[]][] = [
      ["customer", "insert into public.staff_members (user_id, role_id) values ($1, $2)", [u.customer, role]],
      ["support", "update public.staff_members set role_id = $2 where user_id = $1", [u.support, role]],
      ["support", "insert into public.role_permissions (role_id, permission_key) values ($1, 'staff.manage')", [own]],
      ["support", "update public.roles set rank = 100 where id = $1", [own]],
    ];
    for (const [who, sql, args] of tries) {
      expect([0, "42501"], sql).toContain(await touched(user(who), sql, args));
    }
  });
});

describe("a tampered order", () => {
  it.each([0, -1, 1.5, 1_000_000, "2; drop table orders", null])("with quantity %s is refused", async (quantity) => {
    const before = (await c.query("select count(*) n from public.orders")).rows[0].n;
    await expect(placeOrder(c, orderPayload({ items: [{ variant_id: ids.kettle, quantity }] }))).rejects.toBeTruthy();
    expect((await c.query("select count(*) n from public.orders")).rows[0].n).toBe(before);
  });

  it("can't bring its own prices, charges, discounts, status or number", async () => {
    const honest = await placeOrder(c, orderPayload());
    const forged = await placeOrder(
      c,
      orderPayload({
        items: [{ variant_id: ids.kettle, quantity: 1, price: 1, unit_price: 1, line_total: 1, sale_price: 1 }],
        delivery_fee: 0,
        shipping_total: 0,
        discount_total: 999_999,
        grand_total: 1,
        status: "delivered",
        payment_status: "paid",
        number: "1",
      }),
    ).catch((e: Error) => e);
    // Either the whole order is refused or everything the browser made up is ignored.
    if (forged instanceof Error) return;
    const { rows } = await c.query(
      "select number, status, payment_status, grand_total, delivery_fee, discount_total from public.orders where id = any($1) order by placed_at, number",
      [[honest.order_id, forged.order_id]],
    );
    expect(forged.grand_total).toBe(honest.grand_total);
    expect(rows[1]).toMatchObject({ ...rows[0], number: rows[1].number });
    expect(rows[1].number).not.toBe("1");
  });
});

describe("pictures", () => {
  beforeAll(async () => {
    // Just enough of Supabase Storage for its rules to run.
    await c.query(`
      create schema storage;
      create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
      create table storage.objects (id bigint generated always as identity, bucket_id text, name text);
      create function storage.foldername(name text) returns text[] language sql immutable as $$ select string_to_array(name, '/') $$;
      alter table storage.objects enable row level security;
      grant usage on schema storage to anon, authenticated;
      grant all on storage.objects to anon, authenticated;
    `);
    for (const file of [
      "20261209000700_storage",
      "20261211000100_homepage_editable",
      "20261219000200_landing_page_builder",
      "20261224000200_close_unused_rights",
    ]) {
      const sql = readFileSync(`supabase/migrations/${file}.sql`, "utf8");
      // Only the storage part of the homepage file: the rest inserts rows that exist by now.
      await c.query(
        file.includes("homepage") ? (sql.match(/do \$.*?storage\.buckets[\s\S]*?end \$.*?;/)?.[0] ?? "") : sql,
      );
    }
  });
  const put = (who: Actor, bucket: string, name: string) =>
    run(who, "insert into storage.objects (bucket_id, name) values ($1, $2)", [bucket, name]).then(
      () => "stored",
      (e: { code: string }) => (e.code === "42501" ? "refused" : e.code),
    );

  it("only staff can store files, each in the part they manage", async () => {
    for (const bucket of ["product-media", "site-media", "review-media", "invoices", "imports"])
      for (const who of [anon, user("customer")])
        expect(await put(who, bucket, `${u.customer}/x.png`), bucket).toBe("refused");
    expect(await put(user("products"), "product-media", "products/x.png")).toBe("stored");
    expect(await put(user("support"), "product-media", "products/x.png")).toBe("refused");
    expect(await put(user("marketing"), "site-media", "landing-pages/x.png")).toBe("stored");
    expect(await put(user("support"), "site-media", "banners/x.png")).toBe("refused");
    expect(await put(user("owner"), "site-media", "banners/x.png")).toBe("stored");
  });

  it("a picture can join a review only while it waits for staff", async () => {
    const { rows } = await c.query(
      "insert into public.reviews (product_id, user_id, rating, body) values ($1, $2, 5, 'Works well so far') returning id",
      [ids.headphonesProduct, u.customer],
    );
    const add = () =>
      run(user("customer"), "insert into public.review_media (review_id, storage_path) values ($1, 'x.png')", [
        rows[0].id,
      ]);
    await expect(add()).resolves.toBeTruthy();
    await c.query("update public.reviews set status = 'approved' where id = $1", [rows[0].id]);
    await expect(add()).rejects.toMatchObject({ code: "42501" });
  });
});

it("changes to delivery charges and review decisions are in the audit log", async () => {
  await as(c, user("owner"), () => c.query("update public.reviews set status = 'rejected' returning id"), true);
  await as(
    c,
    user("owner"),
    () =>
      c.query(
        "insert into public.delivery_areas (zone_id, division, district, area) select id, 'Dhaka', 'Dhaka', 'test-area' from public.delivery_zones limit 1",
      ),
    true,
  );
  const { rows } = await c.query(
    "select table_name, action from public.audit_logs where actor_id = $1 and table_name in ('reviews', 'delivery_areas') order by 1",
    [u.owner],
  );
  expect(rows).toEqual([
    { table_name: "delivery_areas", action: "INSERT" },
    { table_name: "reviews", action: "UPDATE" },
  ]);
});
