import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { ensureStaff, placeTestOrder, staffSignIn } from "./staff";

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

test.beforeAll(() => ensureStaff({ [owner]: "super_admin", [support]: "support_agent" }));

async function signIn(page: Page, email: string) {
  await staffSignIn(page, email);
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
  const number = await placeTestOrder("01990777101");
  await signIn(page, owner);
  await expect(page.getByText("Orders to handle")).toBeVisible();
  await page.goto("/admin/orders?status=pending");
  await page.getByRole("link", { name: `View order #${number}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(number) })).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByRole("button", { name: "Start processing" })).toBeVisible();
  await expect(page.getByText("Pending to Confirmed")).toBeVisible();
  await page.getByLabel("Internal note").fill("Called the customer, confirmed address.");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("Called the customer, confirmed address.").last()).toBeVisible();
});

test("order buttons work at once while a courier lookup is still loading", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  // The mock provider answers a number ending in 700 only after 15 seconds.
  const number = await placeTestOrder("01990999700");
  await signIn(page, owner);
  await page.goto(`/admin/orders/${number}`);
  const loading = page.getByRole("status", { name: "Loading Steadfast history" });
  await expect(loading).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByRole("button", { name: "Start processing" })).toBeVisible({ timeout: 4000 });
  await expect(loading).toBeVisible();
});

test("owner edits an order, totals follow, history is kept, comments can be edited and deleted", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await page.goto("/admin/orders");
  const row = page.getByRole("row").nth(1);
  const number = (await row.getByRole("cell").first().textContent())!.trim();
  await row.getByRole("link", { name: `View order ${number}` }).click();
  await page.locator("section", { hasText: "Edit order" }).getByRole("button", { name: "Edit", exact: true }).click();
  const address = `E2E edited address ${Date.now()}`;
  await page.getByLabel("Full address").fill(address);
  await page.getByLabel("Delivery charge").fill("123");
  const qty = page.getByRole("textbox", { name: /^Quantity of / }).first();
  await qty.fill(String(Number(await qty.inputValue()) + 1));
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByText("Order updated.")).toBeVisible();
  await expect(page.getByText(address).first()).toBeVisible();
  await expect(page.getByText("Order edited.").first()).toBeVisible();
  // Comments: add, edit, delete.
  await page.getByLabel("Internal note").fill("E2E first comment");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText("E2E first comment")).toBeVisible();
  await page.locator("li").getByRole("button", { name: "Edit", exact: true }).last().click();
  await page.getByLabel("Edit comment").fill("E2E changed comment");
  await page.getByRole("button", { name: "Save comment" }).click();
  await expect(page.getByText("E2E changed comment")).toBeVisible();
  await page.getByRole("button", { name: "Delete", exact: true }).last().click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("E2E changed comment")).toHaveCount(0);
});

test("owner creates a draft product with opening stock", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await page.goto("/admin/products/new");
  const sku = `E2E-${Date.now()}`;
  const name = `E2E test lamp ${sku}`;
  await page
    .getByLabel(/^Product name/)
    .first()
    .fill(name);
  await page.getByLabel("Category *").selectOption({ label: "  Sample Decor" });
  await page.getByLabel("SKU *", { exact: true }).fill(sku);
  await page.getByLabel("Price (৳) *", { exact: true }).fill("999");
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
  await expect(page.getByText(/have access/).first()).toBeVisible();
  await page.goto("/admin/orders");
  await page
    .getByRole("row")
    .nth(1)
    .getByRole("link", { name: /^View order / })
    .click();
  await expect(page.getByText("Ask an order manager to change its status.")).toBeVisible();
});

test("a purchase order adds stock when it is received", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  // A product no other test orders or restocks: they run at the same time.
  const sku = "SMP-ELECTRIC-K-DEFAULT";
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
  const supplier = `E2E supplier ${Date.now()}`;
  const sf = page
    .locator("form")
    .filter({ has: page.locator("[name=contact_name]") })
    .first();
  await sf.locator("[name=name]").fill(supplier);
  await sf.getByRole("button", { name: "Add" }).click();
  await expect(sf.getByRole("status")).toHaveText("Supplier added.");
  await page.reload();
  const po = page.locator("form").filter({ has: page.locator("[name=lines]") });
  await po.locator("[name=supplier_id]").selectOption({ label: supplier });
  await po.locator("[name=lines]").fill(`${sku}, 4, 150`);
  await po.getByRole("button", { name: "Create order" }).click();
  await expect(page.getByRole("heading", { name: /^PO-/ })).toBeVisible();
  await page.getByRole("button", { name: "Receive goods" }).click();
  await page.getByRole("button", { name: "Yes, add to stock" }).click();
  await expect.poll(before).toBe(start + 4);
  await c.end();
});
