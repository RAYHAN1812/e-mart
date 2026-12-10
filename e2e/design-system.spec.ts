import { expect, test } from "@playwright/test";

test("home renders the configured brand", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Sadid Mart home" }).first()).toBeVisible();
  await expect(page).toHaveTitle(/Sadid Mart/);
});

test("shop styleguide shows product cards with BDT prices and stock states", async ({ page }) => {
  await page.goto("/styleguide");
  await expect(page.getByRole("heading", { name: "Shop design system" })).toBeVisible();
  await expect(page.getByText("৳3,450").first()).toBeVisible();
  await expect(page.getByText("Out of stock").first()).toBeVisible();
  await expect(page.getByRole("article").getByText("Only 3 left")).toBeVisible();
});

test("admin styleguide is not indexable and lists every order status", async ({ page }) => {
  await page.goto("/styleguide/admin");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  for (const label of ["Pending", "Out for delivery", "Refunded"]) {
    await expect(page.getByText(label, { exact: true }).last()).toBeVisible();
  }
});

test("brand colours are applied from settings as CSS variables", async ({ page }) => {
  await page.goto("/");
  const primary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue("--brand-primary").trim(),
  );
  expect(primary.toLowerCase()).toBe("#0b4a37");
});

test("signed-out visitors are sent from the admin to staff sign in", async ({ page }) => {
  await page.goto("/admin/orders");
  await expect(page).toHaveURL(/\/admin\/login/);
  await expect(page.getByRole("heading", { name: /Staff sign in/ })).toBeVisible();
});
