import { expect, test } from "@playwright/test";
import { placeTestOrder } from "./staff";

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
  await expect(page.getByText("৳1,340").locator("visible=true").first()).toBeVisible();
  // No quantity picker, SKU or wishlist/compare on the product page; quantity is changed at checkout.
  await expect(page.getByRole("button", { name: "Increase quantity" })).toHaveCount(0);
  await expect(page.getByText(/Sold by|SKU|Availability/)).toHaveCount(0);
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await expect(page.getByRole("button", { name: "কার্টে যোগ হয়েছে" })).toBeVisible();
  if (!isMobile) await expect(page.getByRole("link", { name: "Cart (1 item)" })).toBeVisible();
});

test("the shop's name stands on its own line at the top of the home page, on phones only", async ({
  page,
  isMobile,
}) => {
  await page.goto("/");
  const line = page.locator('[data-home="shop-name"]');
  if (!isMobile) return expect(line).toBeHidden();
  await expect(line).toBeVisible();
  await expect(line).not.toBeEmpty();
  await expect(line).toBeInViewport();
});

test("page 2 of the home page's product list shows other products, straight in view", async ({ page }) => {
  await page.goto("/");
  const list = page.locator("#all-products");
  const names = list.getByRole("heading", { level: 3 });
  const first = await names.allTextContents();
  await list.getByRole("link", { name: "2", exact: true }).click();
  await expect(page).toHaveURL(/\/\?page=2$/);
  await expect(list.getByRole("link", { name: "2", exact: true })).toHaveAttribute("aria-current", "page");
  expect((await names.allTextContents()).filter((n) => first.includes(n))).toEqual([]);
  await expect(names.first()).toBeInViewport();
  // Back from a product: at that product, not at the top of the list.
  const last = list.getByRole("article").last();
  await last.getByRole("link").first().click();
  await expect(page).toHaveURL(/\/product\//);
  await page.goBack();
  await expect(last).toBeInViewport();
  await page.goBack();
  await expect(names).toHaveText(first);
});

test("no product picture carries a New mark, while discounts and flash sales keep theirs", async ({ page }) => {
  for (const path of ["/", "/products", "/c/sample-decor", "/search?q=sample", shirt]) {
    await page.goto(path);
    await expect(page.locator("[data-card-image]").first()).toBeAttached();
    await expect(page.locator("[data-card-image]").getByText("New", { exact: true })).toHaveCount(0);
  }
  await page.goto("/products");
  await expect(page.locator("[data-card-discount]").first()).toBeVisible();
  await expect(page.locator("[data-card-image]").getByText("Flash sale").first()).toBeVisible();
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

test("filters narrow the list down and, on a phone, stay open until the shopper is done", async ({
  page,
  isMobile,
}) => {
  await page.goto("/products");
  const count = async () =>
    Number(
      (
        await page
          .getByText(/^\d+ products?$/)
          .locator("visible=true")
          .innerText()
      ).split(" ")[0],
    );
  const all = await count();
  if (isMobile) await page.getByRole("button", { name: /^Filters/ }).tap();
  const panel = isMobile
    ? page.getByRole("dialog", { name: "Filters" })
    : page.getByRole("complementary", { name: "Filters" }).locator("visible=true");
  // A slow network: the ticks show at once, and the second one doesn't lose the first.
  await page.route("**/products?**", async (r) => {
    await new Promise((ok) => setTimeout(ok, 1_500));
    await r.fallback();
  });
  await panel.getByRole("checkbox", { name: "On sale" }).check({ timeout: 1_000 });
  await panel.getByRole("checkbox", { name: "In stock only" }).check({ timeout: 1_000 });
  await expect(page).toHaveURL(/\/products\?sale=1&stock=1$/);
  await expect(panel.getByRole("checkbox", { name: "On sale" })).toBeChecked();
  await expect(panel.getByRole("checkbox", { name: "In stock only" })).toBeChecked();
  if (isMobile) {
    await panel.getByRole("button", { name: "Show results" }).tap();
    await expect(panel).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Filters (2)" }).locator("visible=true")).toBeVisible();
  }
  await expect.poll(count).toBeLessThan(all);
  if (isMobile) {
    await page.getByRole("button", { name: "Filters (2)" }).locator("visible=true").tap();
    await panel.getByLabel("Minimum price").fill("500");
    await panel.getByRole("button", { name: "Clear all" }).tap();
    await expect(panel.getByRole("checkbox", { name: "On sale" })).not.toBeChecked({ timeout: 1_000 });
    await expect(panel.getByLabel("Minimum price")).toHaveValue("");
    await panel.getByRole("button", { name: "Show results" }).tap();
    await expect.poll(count).toBe(all);
  }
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

test("help pages are linked from every page, and the contact page can be tapped to call", async ({ page }) => {
  await page.goto("/");
  const links = page.getByRole("contentinfo").getByRole("navigation", { name: "Help" }).getByRole("link");
  const hrefs = await links.evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  expect(hrefs).toEqual(["/contact", "/shipping-policy", "/return-refund-policy", "/privacy-policy", "/faq"]);
  for (const href of hrefs) expect((await page.request.get(href!)).status(), href!).toBe(200);
  await page.goto("/contact");
  await expect(page.getByRole("main").getByRole("link", { name: /^Phone:/ })).toHaveAttribute("href", /^tel:\+?\d+$/);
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
    number = await placeTestOrder("01722000000");
  });

  test("needs both the order number and the phone", async ({ page }) => {
    await page.goto(`/track-order?order=${number}`);
    await page.getByLabel("Mobile number").fill("01722000001");
    await page.getByRole("button", { name: "Track your order" }).click();
    await expect(page.getByText("No order matches that number and phone.", { exact: false })).toBeVisible();
    await page.getByLabel("Mobile number").fill("+8801722000000");
    await page.getByRole("button", { name: "Track your order" }).click();
    await expect(
      page.getByRole("heading", { name: `Order ${/^\d+$/.test(number) ? "#" : ""}${number}` }),
    ).toBeVisible();
    await expect(page.getByText("Pending (current status)")).toBeAttached();
  });
});

test("old /products/slug links redirect to /product/slug", async ({ page }) => {
  await page.goto("/products/sample-cotton-shirt");
  await expect(page).toHaveURL(/\/product\/sample-cotton-shirt$/);
});

test("announcement bar scrolls like a headline", async ({ page }) => {
  await page.goto("/");
  const bar = page.getByRole("complementary", { name: "Announcement" });
  await expect(bar).toContainText("হটলাইন:");
  const track = bar.locator(".announcement-track");
  await expect(track).toHaveCSS("animation-name", "pasara-marquee");
  const x1 = await track.evaluate((el) => el.getBoundingClientRect().x);
  await page.waitForTimeout(600);
  const x2 = await track.evaluate((el) => el.getBoundingClientRect().x);
  expect(x2).toBeLessThan(x1);
});
