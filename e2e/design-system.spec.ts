import { expect, test } from "@playwright/test";

test("home renders the configured brand", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sadid Mart হোম" }).first()).toBeVisible();
  await expect(page).toHaveTitle(/Sadid Mart/);
});

test("shop styleguide shows product cards with BDT prices and stock states", async ({ page }) => {
  await page.goto("/styleguide");
  await expect(page.getByRole("heading", { name: "Shop design system" })).toBeVisible();
  await expect(page.getByText("৳৩,৪৫০").first()).toBeVisible();
  await expect(page.getByText("স্টক শেষ").first()).toBeVisible();
  await expect(page.getByRole("article").getByText("মাত্র ৩টি বাকি")).toBeVisible();
});

test("admin styleguide is not indexable and lists every order status", async ({ page }) => {
  await page.goto("/styleguide/admin");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  for (const label of ["অপেক্ষমাণ", "ডেলিভারির পথে", "রিফান্ড হয়েছে"]) {
    await expect(page.getByText(label, { exact: true }).last()).toBeVisible();
  }
});

test("brand colours are applied from settings as CSS variables", async ({ page }) => {
  await page.goto("/");
  const primary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--brand-primary").trim(),
  );
  expect(primary.toLowerCase()).toBe("#006b43");
});

test("signed-out visitors are sent from the admin to staff sign in", async ({ page }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole("heading", { name: /স্টাফ সাইন ইন/ })).toBeVisible();
});
