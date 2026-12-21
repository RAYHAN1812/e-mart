import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser } from "./helpers";

let c: Client;
const u: Record<string, string> = {};
const actor = (k: string) => ({ role: "authenticated" as const, userId: u[k] });
const ins = (name: string, pub: boolean) =>
  c.query(
    "insert into public.testimonials (customer_name, body, rating, is_published, photo_path) values ($1,'Nice',5,$2,'reviews/a.jpg') returning id",
    [name, pub],
  );

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  u.super = await createUser(c, "owner@example.com", "super_admin");
  u.admin = await createUser(c, "admin@example.com", "administrator");
  u.marketing = await createUser(c, "mk@example.com", "marketing_manager");
  u.orders = await createUser(c, "orders@example.com", "order_manager");
  u.support = await createUser(c, "support@example.com", "support_agent");
  u.customer = await createUser(c, "cust@example.com");
});
afterAll(async () => c?.end());

describe("customer reviews permissions", () => {
  it.each(["super", "admin", "marketing"])("%s can create, unpublish and delete", async (k) => {
    await as(c, actor(k), async () => {
      const { rows } = await ins(`R ${k}`, true);
      const upd = await c.query("update public.testimonials set is_published=false where id=$1", [rows[0].id]);
      expect(upd.rowCount).toBe(1);
      const del = await c.query("delete from public.testimonials where id=$1", [rows[0].id]);
      expect(del.rowCount).toBe(1);
    });
  });
  it.each(["orders", "support", "customer"])("%s cannot create, edit or delete", async (k) => {
    const id = (await as(c, actor("super"), async () => (await ins(`Seed ${k}`, true)).rows[0].id, true)) as string;
    await as(c, actor(k), () => expect(ins("Nope", true)).rejects.toThrow(/row-level security/));
    await as(c, actor(k), async () => {
      expect((await c.query("update public.testimonials set body='x' where id=$1", [id])).rowCount).toBe(0);
      expect((await c.query("delete from public.testimonials where id=$1", [id])).rowCount).toBe(0);
    });
  });
  it("anon and shoppers see only published reviews; anon cannot write", async () => {
    await as(
      c,
      actor("super"),
      async () => {
        await ins("PublicOne", true);
        await ins("HiddenOne", false);
      },
      true,
    );
    for (const a of [{ role: "anon" as const }, actor("customer"), actor("support")]) {
      await as(c, a, async () => {
        const { rows } = await c.query("select customer_name from public.testimonials");
        const names = rows.map((r) => r.customer_name);
        expect(names).toContain("PublicOne");
        expect(names).not.toContain("HiddenOne");
      });
    }
    await as(c, { role: "anon" }, () =>
      expect(ins("Anon", true)).rejects.toThrow(/permission denied|row-level security/),
    );
    await as(c, actor("marketing"), async () => {
      const { rows } = await c.query("select customer_name from public.testimonials");
      expect(rows.map((r) => r.customer_name)).toContain("HiddenOne");
    });
  });
});
