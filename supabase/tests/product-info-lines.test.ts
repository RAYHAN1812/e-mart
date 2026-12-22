import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, ids } from "./helpers";

let c: Client;
const u: Record<string, string> = {};
const staff = (k: string) => ({ role: "authenticated" as const, userId: u[k] });

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  u.admin = await createUser(c, "admin@example.com", "administrator");
  u.support = await createUser(c, "support@example.com", "support_agent");
});
afterAll(async () => c?.end());

const read = async (actor: Parameters<typeof as>[1]) =>
  as(c, actor, async () => {
    const { rows } = await c.query("select status_line, estimated_delivery_line from public.products where id=$1", [
      ids.kettle
        ? (await c.query("select product_id from public.product_variants where id=$1", [ids.kettle])).rows[0]
            ?.product_id
        : null,
    ]);
    return rows[0];
  });

describe("optional product status and estimated delivery lines", () => {
  it("are empty (NULL) for existing products, so nothing new shows on the product page", async () => {
    expect(await read({ role: "anon" })).toEqual({ status_line: null, estimated_delivery_line: null });
  });
  it("can be set, read by shoppers, cleared one at a time, and cleared together", async () => {
    const pid = (await c.query("select product_id from public.product_variants where id=$1", [ids.kettle])).rows[0]
      .product_id;
    const set = (a: string | null, b: string | null) =>
      as(
        c,
        staff("admin"),
        async () =>
          (
            await c.query("update public.products set status_line=$2, estimated_delivery_line=$3 where id=$1", [
              pid,
              a,
              b,
            ])
          ).rowCount,
        true,
      );
    expect(await set("স্টকে আছে", "৩–৫ দিন")).toBe(1);
    expect(await read({ role: "anon" })).toEqual({ status_line: "স্টকে আছে", estimated_delivery_line: "৩–৫ দিন" });
    expect(await set(null, "৩–৫ দিন")).toBe(1);
    expect(await read({ role: "anon" })).toEqual({ status_line: null, estimated_delivery_line: "৩–৫ দিন" });
    expect(await set("স্টকে আছে", null)).toBe(1);
    expect(await read({ role: "anon" })).toEqual({ status_line: "স্টকে আছে", estimated_delivery_line: null });
    expect(await set(null, null)).toBe(1);
    expect(await read({ role: "anon" })).toEqual({ status_line: null, estimated_delivery_line: null });
  });
  it("can be left blank when a product is saved through admin_save_product", async () => {
    const id = await as(
      c,
      staff("admin"),
      async () => {
        const cat = (await c.query("select id from public.categories limit 1")).rows[0].id;
        const { rows } = await c.query("select public.admin_save_product($1::jsonb) id", [
          JSON.stringify({
            name: "Blank lines",
            slug: "blank-lines",
            category_id: cat,
            status: "active",
            is_featured: false,
            variants: [{ sku: "BL-1", title: "Default", options: {}, price: 10000, is_default: true }],
          }),
        ]);
        return rows[0].id as string;
      },
      true,
    );
    expect(id).toBeTruthy();
    const { rows } = await c.query("select status_line, estimated_delivery_line from public.products where id=$1", [
      id,
    ]);
    expect(rows[0]).toEqual({ status_line: null, estimated_delivery_line: null });
  });
  it("rejects values over 200 characters and is not writable by support staff", async () => {
    const pid = (await c.query("select product_id from public.product_variants where id=$1", [ids.kettle])).rows[0]
      .product_id;
    await expect(
      as(c, staff("admin"), () =>
        c.query("update public.products set status_line=$2 where id=$1", [pid, "x".repeat(201)]),
      ),
    ).rejects.toThrow(/check constraint/);
    const n = await as(
      c,
      staff("support"),
      async () => (await c.query("update public.products set status_line='hack' where id=$1", [pid])).rowCount,
    );
    expect(n).toBe(0);
  });
});
