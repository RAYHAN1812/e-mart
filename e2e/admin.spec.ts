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
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Dashboard|Welcome/ })).toBeVisible();
}

test("a shopper account can't use the admin", async ({ page }) => {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  await c.query("insert into auth.users (email) values ('e2e-shopper@pasara.local') on conflict do nothing");
  await c.end();
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("e2e-shopper@pasara.local");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("This account is not a staff account.")).toBeVisible();
});

test("owner sees the dashboard and moves an order forward", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await expect(page.getByText("Orders to handle")).toBeVisible();
  await page.goto("/admin/orders?status=pending");
  const first = page.getByRole("row").nth(1).getByRole("link");
  const number = (await first.textContent())!.trim();
  await first.click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(number) })).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByRole("button", { name: "Start processing" })).toBeVisible();
  await expect(page.getByText("অপেক্ষমাণ to নিশ্চিত")).toBeVisible();
  await page.getByLabel("Internal note").fill("Called the customer, confirmed address.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Called the customer, confirmed address.").last()).toBeVisible();
});

test("owner creates a draft product with opening stock", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await page.goto("/admin/products/new");
  const sku = `E2E-${Date.now()}`;
  const name = `E2E test lamp ${sku}`;
  await page.getByLabel("Name", { exact: true }).first().fill(name);
  await page.getByLabel("Category").selectOption({ label: "  নমুনা ঘর সাজানো" });
  await page.getByLabel("SKU").fill(sku);
  await page.getByLabel("Price (৳)", { exact: true }).fill("999");
  await page.getByLabel("Opening stock").fill("12");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}/);
  await expect(page.getByText("In stock: 12")).toBeVisible();
  await page.goto(`/admin/products?q=${encodeURIComponent(sku)}`);
  await expect(page.getByRole("link", { name }).first()).toBeVisible();
});

test("support agents only see what their role allows", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, support);
  const nav = page.getByRole("navigation", { name: "Admin" }).first();
  await expect(nav.getByRole("link", { name: "Orders", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Staff" })).toHaveCount(0);
  await page.goto("/admin/settings");
  await expect(page.getByText(/don.t have access|not allowed|permission/i).first()).toBeVisible();
  await page.goto("/admin/orders");
  await page.getByRole("row").nth(1).getByRole("link").click();
  await expect(page.getByText("Ask an order manager to change its status.")).toBeVisible();
});
