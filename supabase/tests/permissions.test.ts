import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, ids, orderPayload, placeOrder } from "./helpers";

let c: Client;
const u: Record<string, string> = {};
let orderA: { order_id: string; number: string };

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  u.customerA = await createUser(c, "a@example.com");
  u.customerB = await createUser(c, "b@example.com");
  u.super = await createUser(c, "owner@example.com", "super_admin");
  u.admin = await createUser(c, "admin@example.com", "administrator");
  u.orders = await createUser(c, "orders@example.com", "order_manager");
  u.products = await createUser(c, "products@example.com", "product_manager");
  u.support = await createUser(c, "support@example.com", "support_agent");
  orderA = await placeOrder(c, orderPayload({ user_id: u.customerA }));
});
afterAll(async () => c?.end());

const count = async (sql: string, params: unknown[] = []) => Number((await c.query(sql, params)).rows[0].n);
const user = (k: string) => ({ role: "authenticated" as const, userId: u[k] });

describe("supplier costs", () => {
  it("shoppers and customers cannot read cost columns", async () => {
    await as(c, { role: "anon" }, async () => {
      await expect(c.query("select cost_price from public.product_variants")).rejects.toThrow(/permission denied/);
    });
    await as(c, user("customerA"), async () => {
      expect(await count("select count(*) n from public.order_items")).toBe(1);
      await expect(c.query("select unit_cost from public.order_items")).rejects.toThrow(/permission denied/);
    });
  });
  it("storefront views and search still work for shoppers", async () => {
    await as(c, { role: "anon" }, async () => {
      expect(await count("select count(*) n from public.product_cards")).toBe(3);
      const { rows } = await c.query("select public.search_suggest('kettle') r");
      expect(rows[0].r.products.length).toBeGreaterThan(0);
    });
  });
  it("public quotes leave out unit costs", async () => {
    const q = await as(c, { role: "anon" }, async () => {
      const { rows } = await c.query("select public.compute_quote($1::jsonb, 'Dhaka', 'dhanmondi') q", [
        JSON.stringify([{ variant_id: ids.kettle, quantity: 1 }]),
      ]);
      return rows[0].q;
    });
    expect(q.lines).toHaveLength(1);
    expect(q.lines[0]).not.toHaveProperty("unit_cost");
    await as(c, { role: "anon" }, () =>
      expect(c.query("select public.quote_internal('[]'::jsonb, 'Dhaka', 'x')")).rejects.toThrow(/permission denied/),
    );
  });
  it("only catalog or report staff read costs through variant_costs", async () => {
    const read = (k: string) =>
      as(
        c,
        user(k),
        async () => (await c.query("select * from public.variant_costs($1::uuid[])", [[ids.kettle]])).rows.length,
      );
    expect(await read("products")).toBe(1);
    expect(await read("customerA")).toBe(0);
    expect(await read("support")).toBe(0);
  });
});

describe("shoppers", () => {
  it("anonymous visitors see only published catalog data", async () => {
    await as(c, { role: "anon" }, async () => {
      expect(await count("select count(*) n from public.products")).toBe(3);
      expect(await count("select count(*) n from public.product_variants")).toBe(3);
      expect(await count("select count(*) n from public.orders")).toBe(0);
      expect(await count("select count(*) n from public.customers")).toBe(0);
      expect(await count("select count(*) n from public.coupons")).toBe(0);
      expect(await count("select count(*) n from public.audit_logs")).toBe(0);
    });
  });

  it("cannot place orders or change status directly", async () => {
    await expect(as(c, { role: "anon" }, () => c.query("select public.place_order('{}'::jsonb)"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(as(c, user("customerA"), () => c.query("select public.place_order('{}'::jsonb)"))).rejects.toThrow(
      /permission denied/,
    );
    await expect(
      as(c, user("customerA"), () => c.query("select public.set_order_status($1, 'confirmed')", [orderA.order_id])),
    ).rejects.toThrow(/Not allowed/);
    await expect(
      as(c, { role: "anon" }, () => c.query("insert into public.orders (number) values ('x')")),
    ).rejects.toThrow();
  });

  it("customers see only their own orders", async () => {
    await as(c, user("customerA"), async () => {
      expect(await count("select count(*) n from public.orders")).toBe(1);
      expect(await count("select count(*) n from public.order_items")).toBe(1);
    });
    await as(c, user("customerB"), async () => {
      expect(await count("select count(*) n from public.orders")).toBe(0);
      expect(await count("select count(*) n from public.order_items")).toBe(0);
    });
  });

  it("customers cannot edit prices or totals", async () => {
    await as(c, user("customerA"), async () => {
      const r = await c.query("update public.orders set grand_total = 1 where id = $1", [orderA.order_id]);
      expect(r.rowCount).toBe(0);
      const p = await c.query("update public.product_variants set price = 1");
      expect(p.rowCount).toBe(0);
    });
  });

  it("guest tracking needs the matching phone number", async () => {
    await as(c, { role: "anon" }, async () => {
      const ok = await c.query("select public.track_order($1, '01711000000') r", [orderA.number]);
      expect(ok.rows[0].r.status).toBe("pending");
      const no = await c.query("select public.track_order($1, '01999999999') r", [orderA.number]);
      expect(no.rows[0].r).toBeNull();
    });
  });
});

describe("staff roles", () => {
  it("order managers can read and progress orders but not edit products", async () => {
    await as(c, user("orders"), async () => {
      expect(await count("select count(*) n from public.orders")).toBe(1);
      await c.query("select public.set_order_status($1, 'confirmed')", [orderA.order_id]);
      const p = await c.query("update public.products set name = 'x'");
      expect(p.rowCount).toBe(0);
    });
  });

  it("product managers edit products and stock but cannot see orders", async () => {
    await as(c, user("products"), async () => {
      const p = await c.query("update public.products set name = name || '' where id = $1", [ids.headphonesProduct]);
      expect(p.rowCount).toBe(1);
      await c.query("select public.adjust_stock($1, 3, 'purchase', 'Sample restock')", [ids.kettle]);
      expect(await count("select count(*) n from public.orders")).toBe(0);
      expect(await count("select count(*) n from public.customers")).toBe(0);
    });
  });

  it("support agents read orders and customers but cannot change status or stock", async () => {
    await as(c, user("support"), async () => {
      expect(await count("select count(*) n from public.orders")).toBe(1);
      expect(await count("select count(*) n from public.customers")).toBe(1);
    });
    await expect(
      as(c, user("support"), () => c.query("select public.set_order_status($1, 'confirmed')", [orderA.order_id])),
    ).rejects.toThrow(/Not allowed/);
    await expect(
      as(c, user("support"), () => c.query("select public.adjust_stock($1, 1, 'adjustment')", [ids.kettle])),
    ).rejects.toThrow(/Not allowed/);
  });

  it("administrators cannot create super admins or change their own role", async () => {
    await expect(
      as(c, user("admin"), () =>
        c.query(
          "insert into public.staff_members (user_id, role_id) select $1, id from public.roles where key = 'super_admin'",
          [u.customerB],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    await as(c, user("admin"), async () => {
      const r = await c.query(
        "update public.staff_members set role_id = (select id from public.roles where key = 'super_admin') where user_id = $1",
        [u.admin],
      );
      expect(r.rowCount).toBe(0);
      await c.query(
        "insert into public.staff_members (user_id, role_id) select $1, id from public.roles where key = 'support_agent'",
        [u.customerB],
      );
    });
  });

  it("only audit readers see the audit log, and staff edits are recorded with the actor", async () => {
    await as(
      c,
      user("products"),
      () => c.query("update public.products set is_featured = true where id = $1", [ids.headphonesProduct]),
      true,
    );
    await as(c, user("products"), async () => expect(await count("select count(*) n from public.audit_logs")).toBe(0));
    await as(c, user("super"), async () => {
      const { rows } = await c.query(
        "select actor_id from public.audit_logs where table_name = 'products' and record_id = $1 order by id desc limit 1",
        [ids.headphonesProduct],
      );
      expect(rows[0].actor_id).toBe(u.products);
    });
  });
});

describe("reviews", () => {
  it("are pending and unverified until delivered and approved", async () => {
    await as(
      c,
      user("customerB"),
      async () => {
        await c.query(
          "insert into public.reviews (product_id, user_id, rating, status, is_verified) values ($1, $2, 5, 'approved', true)",
          [ids.headphonesProduct, u.customerB],
        );
        const { rows } = await c.query("select status, is_verified from public.reviews where user_id = $1", [
          u.customerB,
        ]);
        expect(rows[0]).toEqual({ status: "pending", is_verified: false });
      },
      true,
    );
    await as(c, { role: "anon" }, async () => expect(await count("select count(*) n from public.reviews")).toBe(0));
    await as(c, user("products"), () => c.query("update public.reviews set status = 'approved'"), true);
    const { rows } = await c.query("select rating_avg::float r, rating_count n from public.products where id = $1", [
      ids.headphonesProduct,
    ]);
    expect(rows[0]).toEqual({ r: 5, n: 1 });
  });
});
