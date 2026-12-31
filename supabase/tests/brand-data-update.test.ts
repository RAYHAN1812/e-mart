import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import type { Client } from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { connect } from "./helpers";

const FILE = "supabase/data-updates/20261230000200_sadid_mart_brand_values.sql";
const CHECK = "supabase/data-updates/20261230000100_check_sadid_mart_brand.sql";
let c: Client;

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", { stdio: "ignore" });
  c = await connect();
}, 60_000);
afterAll(async () => c?.end());

const brand = async () => (await c.query("select value from public.settings where key = 'brand'")).rows[0].value;
const put = (v: unknown) => c.query("update public.settings set value = $1 where key = 'brand'", [JSON.stringify(v)]);
const run = () => c.query(readFileSync(FILE, "utf8"));

it("the check file reads the setting and changes nothing", async () => {
  await put({ name: "Sadid Mart", orderNumberPrefix: "SM" });
  const before = await brand();
  const { rows } = await c.query(readFileSync(CHECK, "utf8"));
  expect(rows[0].contact_values_missing).toContain("phone");
  expect(rows[0].logo_mark_comes_from_default).toBe(true);
  expect(await brand()).toEqual(before);
});

it("fills what the old website took from its code, from the row only the missing parts", async () => {
  await put({
    name: "Sadid Mart",
    orderNumberPrefix: "SM",
    contact: { phone: "01700000000" },
    seo: { defaultTitle: "Mine" },
  });
  await run();
  const b = await brand();
  expect(b.contact).toEqual({
    phone: "01700000000",
    whatsapp: "",
    email: "sadidmartbd@gmail.com",
    address: "Konapara, Demra, Dhaka",
    hours: "Every day, 10 AM to 10 PM",
  });
  expect(b.seo.defaultTitle).toBe("Mine");
  expect(b.seo.titleTemplate).toBe("%s | Sadid Mart");
  expect(b.hiddenCategories).toEqual(["baby-bibs", "camphor-balls", "file-organizers"]);
  expect(b.footerHiddenCategories).toEqual(["health-personal-care"]);
  expect(b.logo.markUrl).toBe("/brand/sadid-mart-mark.png");
  expect(b.logo.iconUrl).toBe("/icon.png");
});

it("keeps choices the shop already saved, including an empty footer list and its own logo", async () => {
  await put({ name: "Sadid Mart", footerHiddenCategories: [], hiddenCategories: ["x"], logo: { markUrl: "/own.png" } });
  await run();
  const b = await brand();
  expect(b.footerHiddenCategories).toEqual([]);
  expect(b.hiddenCategories).toEqual(["x"]);
  expect(b.logo.markUrl).toBe("/own.png");
});

it("changes nothing the second time and touches no other setting", async () => {
  await put({ name: "Sadid Mart" });
  await run();
  const first = (await c.query("select updated_at from public.settings where key = 'brand'")).rows[0].updated_at;
  const others = (
    await c.query(
      "select md5(string_agg(key || value::text, ',' order by key)) m from public.settings where key <> 'brand'",
    )
  ).rows[0].m;
  await new Promise((r) => setTimeout(r, 20));
  await run();
  expect((await c.query("select updated_at from public.settings where key = 'brand'")).rows[0].updated_at).toEqual(
    first,
  );
  expect(
    (
      await c.query(
        "select md5(string_agg(key || value::text, ',' order by key)) m from public.settings where key <> 'brand'",
      )
    ).rows[0].m,
  ).toBe(others);
});

it("stops when there is no brand setting", async () => {
  await c.query("delete from public.settings where key = 'brand'");
  await expect(run()).rejects.toThrow(/does not exist/);
});
