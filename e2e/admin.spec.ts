import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

// Needs the local stack (its /auth/v1 stand-in signs in any account with LOCAL_DEV_PASSWORD)
// and E2E_DB_URL to create staff accounts. Set E2E_AUTH=1 to run.
test.skip(
  !process.env.E2E_AUTH || !process.env.E2E_DB_URL,
  "Needs the local auth stand-in (E2E_AUTH=1) and E2E_DB_URL",
);
test.describe.configure({ mode: "serial" });

const password = process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password";
const owner = "e2e-owner@pasara.local";
const support = "e2e-support@pasara.local";

test.beforeAll(async () => {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  for (const [email, role] of [
    [owner, "super_admin"],
    [support, "support_agent"],
  ]) {
    await c.query(
      `with u as (insert into auth.users (email) values ($1) on conflict (email) do update set email = excluded.email returning id)
       insert into public.staff_members (user_id, role_id) select u.id, r.id from u, public.roles r where r.key = $2
       on conflict (user_id) do update set role_id = excluded.role_id, active = true`,
      [email, role],
    );
  }
  await c.end();
});

async function signIn(page: Page, email: string) {
  await page.goto("/admin/login");
  await page.getByLabel("ইমেইল").fill(email);
  await page.getByLabel("পাসওয়ার্ড").fill(password);
  await page.getByRole("button", { name: "সাইন ইন" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /ড্যাশবোর্ড|স্বাগতম/ })).toBeVisible();
}

test("a shopper account can't use the admin", async ({ page }) => {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  await c.query("insert into auth.users (email) values ('e2e-shopper@pasara.local') on conflict do nothing");
  await c.end();
  await page.goto("/admin/login");
  await page.getByLabel("ইমেইল").fill("e2e-shopper@pasara.local");
  await page.getByLabel("পাসওয়ার্ড").fill(password);
  await page.getByRole("button", { name: "সাইন ইন" }).click();
  await expect(page.getByText("এটি স্টাফ অ্যাকাউন্ট নয়।")).toBeVisible();
});

test("owner sees the dashboard and moves an order forward", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await expect(page.getByText("যে অর্ডারগুলো দেখতে হবে")).toBeVisible();
  await page.goto("/admin/orders?status=pending");
  const first = page.getByRole("row").nth(1).getByRole("link");
  const number = (await first.textContent())!.trim();
  await first.click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(number) })).toBeVisible();
  await page.getByRole("button", { name: "অর্ডার কনফার্ম করুন" }).click();
  await expect(page.getByRole("button", { name: "প্রসেসিং শুরু করুন" })).toBeVisible();
  await expect(page.getByText("অপেক্ষমাণ to নিশ্চিত")).toBeVisible();
  await page.getByLabel("ভেতরের নোট").fill("Called the customer, confirmed address.");
  await page.getByRole("button", { name: "নোট যোগ করুন" }).click();
  await expect(page.getByText("Called the customer, confirmed address.").last()).toBeVisible();
});

test("owner creates a draft product with opening stock", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await page.goto("/admin/products/new");
  const sku = `E2E-${Date.now()}`;
  const name = `E2E test lamp ${sku}`;
  await page.getByLabel("নাম", { exact: true }).first().fill(name);
  await page.getByLabel("ক্যাটাগরি").selectOption({ label: "  নমুনা ঘর সাজানো" });
  await page.getByLabel("SKU").fill(sku);
  await page.getByLabel("দাম (৳)", { exact: true }).fill("999");
  await page.getByLabel("শুরুর স্টক").fill("12");
  await page.getByRole("button", { name: "পণ্য তৈরি করুন" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}/);
  await expect(page.getByText("স্টকে আছে: 12")).toBeVisible();
  await page.goto(`/admin/products?q=${encodeURIComponent(sku)}`);
  await expect(page.getByRole("link", { name }).first()).toBeVisible();
});

test("support agents only see what their role allows", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, support);
  const nav = page.getByRole("navigation", { name: "অ্যাডমিন" }).first();
  await expect(nav.getByRole("link", { name: "অর্ডার", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "সেটিংস" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "স্টাফ" })).toHaveCount(0);
  await page.goto("/admin/settings");
  await expect(page.getByText(/অ্যাক্সেস নেই/).first()).toBeVisible();
  await page.goto("/admin/orders");
  await page.getByRole("row").nth(1).getByRole("link").click();
  await expect(page.getByText("অবস্থা বদলাতে অর্ডার ম্যানেজারকে বলুন।")).toBeVisible();
});

test("a purchase order adds stock when it is received", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  const sku = "SMP-JUTE-TOTE-DEFAULT";
  const before = async () =>
    (
      await c.query(
        "select l.on_hand from public.inventory_levels l join public.product_variants v on v.id = l.variant_id where v.sku = $1",
        [sku],
      )
    ).rows[0].on_hand as number;
  const start = await before();
  await signIn(page, owner);
  await page.goto("/admin/suppliers");
  const supplier = `ই২ই সরবরাহকারী ${Date.now()}`;
  const sf = page
    .locator("form")
    .filter({ has: page.locator("[name=contact_name]") })
    .first();
  await sf.locator("[name=name]").fill(supplier);
  await sf.getByRole("button", { name: "যোগ করুন" }).click();
  await expect(sf.getByRole("status")).toHaveText("সরবরাহকারী যোগ হয়েছে।");
  await page.reload();
  const po = page.locator("form").filter({ has: page.locator("[name=lines]") });
  await po.locator("[name=supplier_id]").selectOption({ label: supplier });
  await po.locator("[name=lines]").fill(`${sku}, 4, 150`);
  await po.getByRole("button", { name: "অর্ডার তৈরি করুন" }).click();
  await expect(page.getByRole("heading", { name: /^PO-/ })).toBeVisible();
  await page.getByRole("button", { name: "মাল বুঝে নিন" }).click();
  await expect(page.getByText("মাল এসেছে", { exact: true }).first()).toBeVisible();
  expect(await before()).toBe(start + 4);
  await c.end();
});
