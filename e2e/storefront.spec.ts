import { expect, test } from "@playwright/test";
import pg from "pg";

// These tests need the sample storefront data (scripts/db-local-reset.sh with WITH_STOREFRONT=1)
// served through the local stack or a staging Supabase project. Set E2E_DATA=1 to run them.
test.skip(!process.env.E2E_DATA, "Needs sample storefront data (E2E_DATA=1)");

const shirt = "/product/sample-cotton-shirt";

test("shopper finds a product from the homepage and adds a size to the cart", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto(shirt);
  await expect(page.getByRole("heading", { level: 1, name: "Sample cotton shirt" })).toBeVisible();
  await page.getByRole("button", { name: "XL" }).click();
  await expect(page.getByText("SKU SMP-COTTON-SHI-XL")).toBeVisible();
  await expect(page.getByText("৳1,340").first()).toBeVisible();
  await page.getByRole("button", { name: "Increase quantity" }).click();
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await expect(page.getByRole("button", { name: "Added to cart" })).toBeVisible();
  if (!isMobile) await expect(page.getByRole("link", { name: "Cart, 2 items" })).toBeVisible();
});

test("product page has Product and Breadcrumb structured data", async ({ page }) => {
  await page.goto(shirt);
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = blocks.map((b) => JSON.parse(b)["@type"]);
  expect(types).toEqual(expect.arrayContaining(["Product", "BreadcrumbList"]));
  const product = JSON.parse(blocks.find((b) => b.includes('"Product"'))!);
  expect(product.offers.priceCurrency).toBe("BDT");
  expect(product.offers.lowPrice).toBe("1290.00");
  await expect(page).toHaveTitle(/Sample cotton shirt/);
});

test("search suggestions lead to the product", async ({ page, isMobile }) => {
  test.skip(isMobile, "Search box is in the desktop header; mobile uses the search page");
  await page.goto("/");
  await page.getByRole("combobox", { name: "Search products" }).first().fill("sneaker");
  await page.getByRole("option", { name: /Sample canvas sneakers/ }).click();
  await expect(page).toHaveURL(/\/product\/sample-canvas-sneakers/);
});

test("category listing sorts by price", async ({ page }) => {
  await page.goto("/c/sample-electronics?sort=price_asc");
  await expect(page.getByRole("heading", { level: 1, name: "Sample Electronics" })).toBeVisible();
  const prices = await page
    .locator("article[data-price]")
    .evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-price"))));
  expect(prices.length).toBeGreaterThan(2);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));
});

test("wishlist and compare keep products across pages", async ({ page }) => {
  await page.goto(shirt);
  await page.getByRole("button", { name: "Save to wishlist", exact: true }).click();
  await page.getByRole("button", { name: "Compare" }).click();
  await page.goto("/product/sample-canvas-sneakers");
  await page.getByRole("button", { name: "Compare" }).click();
  await page.goto("/wishlist");
  await expect(page.getByRole("link", { name: /Sample cotton shirt/ }).first()).toBeVisible();
  await page.goto("/compare");
  await expect(page.getByRole("columnheader", { name: /Sample cotton shirt/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /Sample canvas sneakers/ })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "কাপড়" })).toBeVisible();
});

test("policy pages render and unknown pages are not found", async ({ page }) => {
  await page.goto("/shipping-policy");
  await expect(page.getByRole("heading", { level: 1, name: "Shipping policy" })).toBeVisible();
  await expect(page.getByText(/Inside Dhaka city: ৳70/)).toBeVisible();
  await page.goto("/faq");
  const faq = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(faq.some((b) => JSON.parse(b)["@type"] === "FAQPage")).toBe(true);
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByText(/not found/i).first()).toBeVisible();
  expect((await page.goto("/product/no-such-product"))?.status()).toBe(404);
});

test("account pages send signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/account/profile");
  await expect(page).toHaveURL(/\/account\/login\?next=%2Faccount%2Fprofile/);
  await expect(page.getByRole("tab", { name: "Create account" })).toBeVisible();
});

test.describe("order tracking", () => {
  let number = "";
  test.beforeAll(async () => {
    test.skip(!process.env.E2E_DB_URL, "Needs E2E_DB_URL to create a test order");
    const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
    await c.connect();
    await c.query("begin; set local role service_role");
    const { rows } = await c.query(`select public.place_order($1::jsonb) ->> 'number' as n`, [
      JSON.stringify({
        customer: { name: "E2E Buyer", phone: "01722000000" },
        address: { division: "Dhaka", district: "Dhaka", area: "dhanmondi", address_line: "House 1, Road 2" },
        payment_method: "cod",
        items: [{ variant_id: "074773eb-de14-518b-8e35-d6472da08a1f", quantity: 1 }],
      }),
    ]);
    await c.query("commit");
    await c.end();
    number = rows[0].n;
  });

  test("needs both the order number and the phone", async ({ page }) => {
    await page.goto(`/track-order?order=${number}`);
    await page.getByLabel("Mobile number").fill("01722000001");
    await page.getByRole("button", { name: "Track your order" }).click();
    await expect(page.getByText("No order matches that number and phone.", { exact: false })).toBeVisible();
    await page.getByLabel("Mobile number").fill("+8801722000000");
    await page.getByRole("button", { name: "Track your order" }).click();
    await expect(page.getByRole("heading", { name: `Order ${number}` })).toBeVisible();
    await expect(page.getByText("Pending (current status)")).toBeAttached();
  });
});

test("old /products/slug links redirect to /product/slug", async ({ page }) => {
  await page.goto("/products/sample-cotton-shirt");
  await expect(page).toHaveURL(/\/product\/sample-cotton-shirt$/);
});
