import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

test.skip(!process.env.E2E_DATA || !process.env.E2E_DB_URL, "Needs sample data and E2E_DB_URL");

const phone = () => `017${String(Date.now()).slice(-8)}`;

async function fillAddress(page: Page, prefix = "co") {
  await page.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  await page.locator(`#${prefix}-area`).selectOption("dhanmondi");
  await page.locator(`#${prefix}-address`).fill("বাড়ি ১০, রোড ৫, ধানমন্ডি");
}

test("guest checks out with cash on delivery and sees the confirmation", async ({ page }) => {
  await page.goto("/products/sample-silicone-phone-case?utm_source=e2e");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/cart");
  await expect(page.getByText("নমুনা সিলিকন ফোন কভার").first()).toBeVisible();
  await page.getByRole("link", { name: "চেকআউট করুন" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "চেকআউট" })).toBeVisible();
  // No delivery charge is assumed before the shopper picks inside or outside Dhaka.
  await expect(page.getByRole("radio", { name: /ঢাকার বাহিরে/ })).not.toBeChecked();
  const p = phone();
  await page.locator("#co-name").fill("ই২ই গ্রাহক");
  await page.locator("#co-phone").fill(p);
  await fillAddress(page);
  await expect(page.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect(page).toHaveURL(/\/order\/SM-/, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: /আপনার অর্ডার নেওয়া হয়েছে/ })).toBeVisible();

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

test("অর্ডার করুন opens the order page with only that product, priced for outside Dhaka", async ({ page }) => {
  await page.goto("/products/sample-silicone-phone-case");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/products/sample-steel-water-bottle");
  await page.getByRole("button", { name: "অর্ডার করুন" }).first().click();
  await expect(page).toHaveURL(/\/checkout\?buy=/);
  await expect(page.getByText("এই অর্ডারে শুধু এই পণ্যটি থাকবে")).toBeVisible();
  await expect(page.getByText("নমুনা স্টিলের পানির বোতল").first()).toBeVisible();
  await expect(page.getByText("নমুনা সিলিকন ফোন কভার")).toHaveCount(0);
  await page.getByRole("radio", { name: /ঢাকার বাহিরে/ }).check();
  await page.locator("#co-division").selectOption("Chattogram");
  await page.locator("#co-district").selectOption("Cumilla");
  await expect(page.getByText("৳১০০").first()).toBeVisible();
});

test("checkout rejects an invalid phone number", async ({ page }) => {
  await page.goto("/products/sample-silicone-phone-case");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/checkout");
  await page.locator("#co-name").fill("ভুল নম্বর");
  await page.locator("#co-phone").fill("12345");
  await fillAddress(page);
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect(page.getByText("সঠিক মোবাইল নম্বর দিন (০১XXXXXXXXX)")).toBeVisible();
  await expect(page).toHaveURL(/\/checkout/);
});

test("an abandoned checkout is saved as an incomplete order", async ({ page }) => {
  await page.goto("/products/sample-silicone-phone-case");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/checkout");
  const p = phone();
  await page.locator("#co-name").fill("চলে যাওয়া গ্রাহক");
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
  await expect(page.getByText("৪০৪").first()).toBeVisible();
  expect(res).not.toBeNull();
});
