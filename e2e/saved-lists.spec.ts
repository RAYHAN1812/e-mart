import { expect, test, type Page } from "@playwright/test";

/** All products and the categories are saved whole. With a filter, an order or a page number they are made at each visit. */

const cacheControl = async (page: Page, path: string) =>
  (await page.request.get(path, { maxRedirects: 0 })).headers()["cache-control"] ?? "";

test("plain lists come from the saved copy, with their products in it", async ({ page }) => {
  for (const path of ["/products", "/c/sample-electronics", "/products?utm_source=facebook&fbclid=abc"]) {
    // Another test may just have saved something in the admin: the first visit after that makes the page anew.
    await expect.poll(() => cacheControl(page, path), path).toContain("s-maxage");
    const res = await page.request.get(path);
    expect(res.status(), path).toBe(200);
    const html = await res.text();
    expect(html.match(/<article/g)?.length ?? 0, path).toBeGreaterThan(2);
    expect(html, path).toContain(`${path.split("?")[0]}"`); // the canonical address, not the internal one
    expect(html, path).not.toMatch(/rel="canonical" href="[^"]*\/list\//);
  }
});

test("filtered lists, search, checkout and account are never saved", async ({ page }) => {
  for (const path of [
    "/products?sort=price_asc",
    "/products?page=2",
    "/products?brand=x",
    "/c/sample-electronics?sale=1",
    "/search",
    "/search?q=sample",
    "/checkout",
    "/account/login",
  ])
    expect(await cacheControl(page, path), path).toContain("no-store");
});

test("unknown categories and the internal addresses answer 404", async ({ page }) => {
  for (const path of [
    "/c/no-such-category",
    "/c/no-such-category?sort=newest",
    "/list/products",
    "/list/c/sample-audio",
  ])
    expect((await page.request.get(path)).status(), path).toBe(404);
});

test("choosing an order on a saved list, clearing it and going back always show the right products", async ({
  page,
}) => {
  const prices = () =>
    page
      .locator("article[data-price]")
      .locator("visible=true")
      .evaluateAll((els) => els.map((e) => Number(e.getAttribute("data-price"))));
  const sorted = (a: number[]) => [...a].sort((x, y) => x - y);
  const sort = page.getByLabel("Sort by").locator("visible=true");
  for (const path of ["/products", "/c/sample-electronics"]) {
    await page.goto(`${path}?utm_source=facebook`);
    await expect.poll(async () => (await prices()).length).toBeGreaterThan(2);
    const plain = await prices();
    expect(plain).not.toEqual(sorted(plain));

    // The name of the advert stays in the address.
    await sort.selectOption("price_asc");
    await expect(page).toHaveURL(`${path}?utm_source=facebook&sort=price_asc`);
    await expect.poll(async () => (await prices()).join()).not.toBe(plain.join());
    await expect.poll(async () => (await prices()).length).toBeGreaterThan(2);
    const cheap = await prices();
    expect(cheap).toEqual(sorted(cheap));
    await expect(sort).toHaveValue("price_asc");

    await sort.selectOption("relevance");
    await expect(page).toHaveURL(`${path}?utm_source=facebook`);
    await expect.poll(prices).toEqual(plain);
    await page.goBack();
    await expect.poll(prices).toEqual(cheap);
    await page.goBack();
    await expect.poll(prices).toEqual(plain);
    await expect(sort).toHaveValue("relevance");
  }
});

test("page 2 of all products shows other products, and Back returns to page 1", async ({ page }) => {
  await page.goto("/products");
  const names = page.getByRole("article").getByRole("heading", { level: 3 }).locator("visible=true");
  await expect(names.first()).toBeVisible();
  const first = await names.allTextContents();
  await page.getByRole("navigation", { name: "Pages" }).getByRole("link", { name: "2", exact: true }).click();
  await expect(page).toHaveURL(/\/products\?page=2$/);
  await expect.poll(async () => (await names.allTextContents()).filter((n) => first.includes(n))).toEqual([]);
  await page.goBack();
  await expect(names).toHaveText(first);
});

test("on a phone the filter panel stays open and in place after the first choice, and Back doesn't open it again", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, "phones only");
  await page.setViewportSize({ width: 390, height: 500 });
  await page.goto("/products");
  await page
    .getByRole("button", { name: /^Filters/ })
    .locator("visible=true")
    .tap();
  const panel = page.getByRole("dialog", { name: "Filters" });
  const choice = panel.getByRole("radio", { name: /or more off/ }).first();
  const scrolled = () => panel.evaluate((e) => e.scrollTop);
  await panel.evaluate((e) => (e.scrollTop = 150));
  await expect(choice).toBeInViewport();
  await choice.check();
  await expect(page).toHaveURL(/\/products\?discount=\d+$/);
  await expect(choice).toBeChecked();
  await expect.poll(scrolled).toBeGreaterThan(100);
  // "Clear all" goes back to the saved list, with the panel still open.
  await panel.getByRole("button", { name: "Clear all" }).tap();
  await expect(page).toHaveURL(/\/products$/);
  await expect(choice).not.toBeChecked();
  await choice.check();
  await expect(page).toHaveURL(/\/products\?discount=\d+$/);
  await panel.getByRole("button", { name: "Show results" }).tap();
  await expect(panel).toHaveCount(0);
  await page.goBack();
  await expect(page).toHaveURL(/\/products$/);
  await expect(page.getByRole("button", { name: "Filters", exact: true }).locator("visible=true")).toBeVisible();
  await expect(panel).toHaveCount(0);
});
