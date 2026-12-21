import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser } from "./helpers";

let c: Client;
let staff: string;

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  staff = await createUser(c, "owner@example.com", "super_admin");
});
afterAll(async () => c?.end());

describe("external_lookup_cache", () => {
  it("is invisible to shoppers and even to signed-in staff; only the server can use it", async () => {
    await as(c, { role: "anon" }, async () => {
      await expect(c.query("select * from public.external_lookup_cache")).rejects.toThrow(/permission denied/);
    });
    await as(c, { role: "authenticated", userId: staff }, async () => {
      await expect(c.query("select * from public.external_lookup_cache")).rejects.toThrow(/permission denied/);
    });
    await as(c, { role: "authenticated", userId: staff }, async () => {
      await expect(
        c.query("insert into public.external_lookup_cache (provider, phone, payload) values ('x','01','{}')"),
      ).rejects.toThrow(/permission denied/);
    });
    await as(c, { role: "service_role" }, async () => {
      await c.query(
        "insert into public.external_lookup_cache (provider, phone, payload) values ('fraudchecker','01712345678','{}')",
      );
      const { rows } = await c.query("select count(*)::int n from public.external_lookup_cache");
      expect(rows[0].n).toBe(1);
    });
  });
});
