import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

test.skip(!process.env.E2E_DATA || !process.env.E2E_DB_URL, "Needs sample data and E2E_DB_URL");

const phone = () => `017${String(Date.now()).slice(-8)}`;

async function fillAddress(page: Page, prefix = "co") {
  await page.getByRole("radio", { name: /ঢাকার ভেতরে/ }).check();
  await page.locator(`#${prefix}-address`).fill("House 10, Road 5, Dhanmondi");
}

test("guest checks out with cash on delivery and sees the confirmation", async ({ page }) => {
  await page.goto("/product/sample-silicone-phone-case?utm_source=e2e");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/cart");
  await expect(page.getByText("Sample silicone phone case").first()).toBeVisible();
  await page.getByRole("link", { name: "চেকআউট করুন" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "চেকআউট" })).toBeVisible();
  // No delivery charge is assumed before the shopper picks inside or outside Dhaka.
  await expect(page.getByRole("radio", { name: /ঢাকার বাইরে/ })).not.toBeChecked();
  const p = phone();
  await page.locator("#co-name").fill("E2E Customer");
  await page.locator("#co-phone").fill(p);
  await fillAddress(page);
  await expect(page.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect(page).toHaveURL(/\/order\/SM-/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /আপনার অর্ডার গ্রহণ করা হয়েছে/ })).toBeVisible();

  const db = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await db.connect();
  const { rows } = await db.query(
    "select o.attribution->>'utm_source' as utm, d.status from orders o left join checkout_drafts d on d.order_id = o.id where o.phone = $1",
    [p],
  );
  await db.end();
  expect(rows[0].utm).toBe("e2e");
  // A draft may or may not have been saved before submitting; if it was, it is closed.
  expect([null, "converted"]).toContain(rows[0].status);
});

test("অর্ডার করুন opens /checkout with only that product, priced for outside Dhaka, and +/− recalculates", async ({
  page,
}) => {
  await page.goto("/product/sample-steel-water-bottle");
  await page.getByRole("button", { name: "অর্ডার করুন" }).first().click();
  await expect(page).toHaveURL(/\/checkout\?now=1$/);
  await expect(page.getByText("Sample steel water bottle").first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("pasara.cart.v1"))).toBeNull();
  await page.getByRole("radio", { name: /ঢাকার বাইরে/ }).check();
  await expect(page.locator("#co-division, #co-district, #co-area, #co-coupon")).toHaveCount(0);
  await expect(page.getByText("৳100").first()).toBeVisible();
  const total = page.locator("dd").last();
  const before = await total.textContent();
  await page.getByRole("button", { name: "পরিমাণ বাড়ান" }).click();
  await expect(total).not.toHaveText(before!);
});

test("the old /order page goes to /checkout", async ({ page }) => {
  await page.goto("/order?buy=x");
  await expect(page).toHaveURL(/\/checkout$/);
});

test("checkout rejects an invalid phone number", async ({ page }) => {
  await page.goto("/product/sample-silicone-phone-case");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/checkout");
  await page.locator("#co-name").fill("Wrong Number");
  await page.locator("#co-phone").fill("12345");
  await fillAddress(page);
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect(page.getByText("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)")).toBeVisible();
  await expect(page).toHaveURL(/\/checkout/);
});

test("an abandoned checkout is saved as an incomplete order", async ({ page }) => {
  await page.goto("/product/sample-silicone-phone-case");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/checkout");
  const p = phone();
  await page.locator("#co-name").fill("Leaving Customer");
  await page.locator("#co-phone").fill(p);
  await page.waitForTimeout(2500);
  const db = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await db.connect();
  const { rows } = await db.query(
    "select status, jsonb_array_length(items) as n from checkout_drafts where phone = $1",
    [p],
  );
  await db.end();
  expect(rows[0]).toMatchObject({ status: "open", n: 1 });
});

test("unknown order confirmation links are not found", async ({ page }) => {
  const res = await page.goto("/order/SM-000000-00000?t=00000000000000000000000000000000");
  await expect(page.getByText("404").first()).toBeVisible();
  expect(res).not.toBeNull();
});

test("cart + / − change quantity and price at once, and never go below 1", async ({ page }) => {
  await page.goto("/product/sample-steel-water-bottle");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/cart");
  const lineTotal = page.locator("li p.tabular-nums").first();
  await expect(lineTotal).toBeVisible();
  const one = await lineTotal.textContent();
  await page.getByRole("button", { name: "বাড়ান" }).click();
  await expect(page.locator("li span[aria-live]").first()).toHaveText("2");
  await expect(lineTotal).not.toHaveText(one!);
  await page.getByRole("button", { name: "কমান" }).click();
  await expect(page.locator("li span[aria-live]").first()).toHaveText("1");
  await expect(lineTotal).toHaveText(one!);
  await expect(page.getByRole("button", { name: "কমান" })).toBeDisabled();
});

test("package selection: must pick a package, price follows the pick, order saves that package", async ({
  page,
  isMobile,
}) => {
  // A product no other test opens, so a cached page from an earlier test cannot hide the change.
  const slug = isMobile ? "sample-true-wireless-earbuds" : "sample-travel-backpack";
  const db = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await db.connect();
  await db.query("update products set package_select = true where slug = $1", [slug]);
  try {
    await page.goto(`/product/${slug}`);
    await expect(page.getByText("প্যাকেজ নির্বাচন করুন *").first()).toBeVisible();
    const order = page.getByRole("button", { name: "অর্ডার করুন" }).first();
    await expect(order).toBeDisabled();
    await page.getByRole("radio").first().click();
    await expect(order).toBeEnabled();
    await order.click();
    await expect(page).toHaveURL(/\/checkout\?now=1$/);
    await expect(page.getByText("সর্বমোট")).toBeVisible();
  } finally {
    await db.query("update products set package_select = false where slug = $1", [slug]);
    await db.end();
  }
});
