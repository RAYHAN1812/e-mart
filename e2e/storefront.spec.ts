import { expect, test } from "@playwright/test";
import pg from "pg";

// These tests need the sample storefront data (scripts/db-local-reset.sh with WITH_STOREFRONT=1)
// served through the local stack or a staging Supabase project. Set E2E_DATA=1 to run them.
test.skip(!process.env.E2E_DATA, "Needs sample storefront data (E2E_DATA=1)");

const shirt = "/products/sample-cotton-shirt";

test("shopper finds a product from the homepage and adds a size to the cart", async ({ page, isMobile }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.goto(shirt);
  await expect(page.getByRole("heading", { level: 1, name: "নমুনা সুতি শার্ট" })).toBeVisible();
  await page.getByRole("button", { name: "XL" }).click();
  await expect(page.getByText("পণ্য কোড SMP-COTTON-SHI-XL")).toBeVisible();
  await expect(page.getByText("৳১,৩৪০").first()).toBeVisible();
  await page.getByRole("button", { name: "পরিমাণ বাড়ান" }).click();
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await expect(page.getByRole("button", { name: "কার্টে যোগ হয়েছে" })).toBeVisible();
  if (!isMobile) await expect(page.getByRole("link", { name: "কার্ট, ২টি পণ্য" })).toBeVisible();
});

test("product page has Product and Breadcrumb structured data", async ({ page }) => {
  await page.goto(shirt);
  const blocks = await page.locator('script[type="application/ld+json"]').allTextContents();
  const types = blocks.map((b) => JSON.parse(b)["@type"]);
  expect(types).toEqual(expect.arrayContaining(["Product", "BreadcrumbList"]));
  const product = JSON.parse(blocks.find((b) => b.includes('"Product"'))!);
  expect(product.offers.priceCurrency).toBe("BDT");
  expect(product.offers.lowPrice).toBe("1290.00");
  await expect(page).toHaveTitle(/নমুনা সুতি শার্ট/);
});

test("search suggestions lead to the product", async ({ page, isMobile }) => {
  test.skip(isMobile, "Search box is in the desktop header; mobile uses the search page");
  await page.goto("/");
  await page.getByRole("combobox", { name: "পণ্য খুঁজুন" }).first().fill("স্নিকার");
  await page.getByRole("option", { name: /নমুনা ক্যানভাস স্নিকার/ }).click();
  await expect(page).toHaveURL(/\/products\/sample-canvas-sneakers/);
});

test("category listing sorts by price", async ({ page }) => {
  await page.goto("/c/sample-electronics?sort=price_asc");
  await expect(page.getByRole("heading", { level: 1, name: "নমুনা ইলেকট্রনিক্স" })).toBeVisible();
  const prices = await page
    .locator("article[data-price]")
    .evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-price"))));
  expect(prices.length).toBeGreaterThan(2);
  expect(prices).toEqual([...prices].sort((a, b) => a - b));
});

test("wishlist and compare keep products across pages", async ({ page }) => {
  await page.goto(shirt);
  await page.getByRole("button", { name: "উইশলিস্টে রাখুন", exact: true }).click();
  await page.getByRole("button", { name: "তুলনা করুন" }).click();
  await page.goto("/products/sample-canvas-sneakers");
  await page.getByRole("button", { name: "তুলনা করুন" }).click();
  await page.goto("/wishlist");
  await expect(page.getByRole("link", { name: /নমুনা সুতি শার্ট/ }).first()).toBeVisible();
  await page.goto("/compare");
  await expect(page.getByRole("columnheader", { name: /নমুনা সুতি শার্ট/ })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: /নমুনা ক্যানভাস স্নিকার/ })).toBeVisible();
  await expect(page.getByRole("rowheader", { name: "কাপড়" })).toBeVisible();
});

test("policy pages render and unknown pages are not found", async ({ page }) => {
  await page.goto("/shipping-policy");
  await expect(page.getByRole("heading", { level: 1, name: "ডেলিভারি নীতি" })).toBeVisible();
  await expect(page.getByText(/ঢাকা সিটির ভেতরে: ৳৭০/)).toBeVisible();
  await page.goto("/faq");
  const faq = await page.locator('script[type="application/ld+json"]').allTextContents();
  expect(faq.some((b) => JSON.parse(b)["@type"] === "FAQPage")).toBe(true);
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByText(/পাওয়া যায়নি/).first()).toBeVisible();
  expect((await page.goto("/products/no-such-product"))?.status()).toBe(404);
});

test("account pages send signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/account/profile");
  await expect(page).toHaveURL(/\/account\/login\?next=%2Faccount%2Fprofile/);
  await expect(page.getByRole("tab", { name: "অ্যাকাউন্ট খুলুন" })).toBeVisible();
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
    await page.getByLabel("মোবাইল নম্বর").fill("01722000001");
    await page.getByRole("button", { name: "অর্ডার ট্র্যাক করুন" }).click();
    await expect(page.getByText("এই নম্বর ও ফোনে কোনো অর্ডার পাওয়া যায়নি।", { exact: false })).toBeVisible();
    await page.getByLabel("মোবাইল নম্বর").fill("+8801722000000");
    await page.getByRole("button", { name: "অর্ডার ট্র্যাক করুন" }).click();
    await expect(page.getByRole("heading", { name: `অর্ডার ${number}` })).toBeVisible();
    await expect(page.getByText("অপেক্ষমাণ (বর্তমান অবস্থা)")).toBeAttached();
  });
});
