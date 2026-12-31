import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { orderFromCard } from "./staff";

// Reads the real dataLayer of a real purchase. googletagmanager.com is blocked, so nothing is ever sent to Google.
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL || !process.env.E2E_DATA, "Needs the local stack");

type Ecom = {
  currency: string;
  value: number;
  transaction_id?: number;
  shipping?: number;
  items: { item_id: number; item_name: string; item_variant?: string; price: number; quantity: number }[];
};
type Entry = { event?: string; source?: string; ecommerce?: Ecom | null };
const events = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as { dataLayer?: Entry[] }).dataLayer ?? []).filter((e) => e.event && e.ecommerce),
  ) as Promise<Required<Entry>[]>;
const eventNamed = async (page: Page, name: string) => {
  await expect.poll(async () => (await events(page)).some((e) => e.event === name)).toBe(true);
  return (await events(page)).filter((e) => e.event === name);
};

test("view, cart, checkout and purchase events carry the right numbers, once, with no personal data after a no", async ({
  page,
}) => {
  await page.addInitScript(() => localStorage.setItem("sm_consent", "denied"));
  await page.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.abort());
  const phone = `018${String(Date.now()).slice(-8)}`;
  await page.goto("/product/sample-silicone-phone-case");
  const [view] = await eventNamed(page, "view_item");
  expect(view.ecommerce).toMatchObject({ currency: "BDT", value: 450 });
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  const [add] = await eventNamed(page, "add_to_cart");
  expect(add.ecommerce!.items[0]).toMatchObject({ price: 450, quantity: 1 });

  await page.goto("/checkout");
  await page.locator("#co-name").fill("Tracking Person");
  await page.locator("#co-phone").fill(phone);
  await page.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  await page.locator("#co-address").fill("Secret House 77, Dhanmondi");
  await expect(page.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();
  const begin = await eventNamed(page, "begin_checkout");
  expect(begin).toHaveLength(1);
  expect((await events(page)).filter((e) => e.event === "purchase")).toHaveLength(0);
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect(page.locator("[data-order-success]")).toBeVisible({ timeout: 20_000 });

  const bought = await eventNamed(page, "purchase");
  expect(bought).toHaveLength(1);
  const db = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await db.connect();
  const { rows } = await db.query(
    `select o.number, o.subtotal::int as subtotal, o.delivery_fee::int as fee, i.product_name as name, i.quantity,
       i.unit_price::int as price, p.public_id::int as item, c.name as category
     from orders o join order_items i on i.order_id = o.id join products p on p.id = i.product_id
       join categories c on c.id = p.category_id where o.phone = $1`,
    [phone],
  );
  expect(bought[0].ecommerce).toMatchObject({
    transaction_id: Number(rows[0].number),
    currency: "BDT",
    value: rows[0].subtotal / 100,
    shipping: rows[0].fee / 100,
    tax: 0,
  });
  // The whole entry, as Google Tag Manager reads it.
  expect(bought[0]).toMatchObject({ event: "purchase", source: "store" });
  expect(Object.keys(bought[0].ecommerce!).sort()).toEqual(
    ["currency", "items", "shipping", "tax", "transaction_id", "value"].sort(),
  );
  expect(bought[0].ecommerce!.items).toEqual([
    {
      item_id: rows[0].item,
      item_name: rows[0].name,
      item_variant: expect.stringMatching(/./),
      item_category: rows[0].category,
      discount: 0,
      price: rows[0].price / 100,
      quantity: rows[0].quantity,
    },
  ]);
  const all = await page.evaluate(() => JSON.stringify((window as unknown as { dataLayer: unknown[] }).dataLayer));
  for (const secret of [phone, "Tracking Person", "Secret House"]) expect(all).not.toContain(secret);

  // Refreshing the confirmation page must not count the sale again.
  await page.reload();
  await expect(page.getByRole("heading", { name: /সফলভাবে গ্রহণ করা হয়েছে/ })).toBeVisible();
  await page.waitForTimeout(800);
  expect((await events(page)).filter((e) => e.event === "purchase")).toHaveLength(0);

  // On another device nothing is remembered, so the order itself decides: a sale that failed is never reported.
  const link = (await page.getByRole("link", { name: "আমার অর্ডার দেখুন" }).getAttribute("href"))!;
  const elsewhere = async () => {
    const other = await (await page.context().browser()!.newContext()).newPage();
    await other.goto(new URL(link, page.url()).href);
    await expect(other.getByText(rows[0].number).first()).toBeVisible();
    await other.waitForTimeout(500);
    const sales = (await events(other)).filter((e) => e.event === "purchase").length;
    await other.context().close();
    return sales;
  };
  for (const change of [
    "status = 'cancelled'",
    "status = 'pending', payment_method = 'bkash', payment_status = 'failed'",
  ]) {
    await db.query(`update orders set ${change} where phone = $1`, [phone]);
    expect(await elsewhere()).toBe(0);
  }
  await db.end();
});

// Only the purchase holds the customer. Nobody is asked: consent is granted on the first visit.
for (const place of ["checkout", "product card"] as const) {
  test(`with no question asked, the purchase event alone carries the customer (${place})`, async ({ page }) => {
    await page.route(/googletagmanager\.com|google-analytics\.com/, (r) => r.abort());
    const field = (name: string) => page.locator(`#co-${name}`);
    const phone = `017${String(Date.now()).slice(-8)}`;
    if (place === "checkout") {
      await page.goto("/product/sample-silicone-phone-case");
      await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
      await eventNamed(page, "add_to_cart");
      await page.goto("/checkout");
    } else {
      await orderFromCard(page);
    }
    await field("name").fill("mohammad abdul gaffer");
    await field("phone").fill(phone);
    await page.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
    await field("address").fill("hajiganj,chadpur");
    // Pressed before the new area's total has arrived, the checkout asks for a second press.
    await expect(page.locator("main [aria-busy]")).toHaveAttribute("aria-busy", "false");
    await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
    await expect(page.locator("[data-order-success]")).toBeVisible({ timeout: 20_000 });
    await eventNamed(page, "purchase");
    const all = await page.evaluate(
      () => (window as unknown as { dataLayer: Record<string, unknown>[] }).dataLayer as Record<string, unknown>[],
    );
    const sales = all.filter((e) => e.event === "purchase");
    expect(sales).toHaveLength(1);
    expect(sales[0]!.user_data).toEqual({
      first_name: "mohammad",
      last_name: "abdul gaffer",
      phone: `+88${phone}`,
      country: "bd",
      address: "hajiganj,chadpur",
    });
    const rest = JSON.stringify(all.filter((e) => e.event !== "purchase"));
    for (const secret of [phone, "gaffer", "hajiganj"]) expect(rest).not.toContain(secret);
    expect(all.slice(all.indexOf(sales[0]!) + 1)).toContainEqual({ user_data: null });
    // Opening the confirmation page afterwards doesn't count the order, or show the customer, again.
    await page.getByRole("link", { name: "আমার অর্ডার দেখুন" }).click();
    await expect(page.getByRole("heading", { name: /সফলভাবে গ্রহণ করা হয়েছে/ })).toBeVisible();
    await page.waitForTimeout(800);
    expect((await events(page)).filter((e) => e.event === "purchase")).toHaveLength(0);
  });
}

// Tag Assistant opens the shop in a window and talks to it through window.opener.
test("Google Tag Assistant can stay in touch with the shop's window, any other site can't", async ({
  page,
  baseURL,
}) => {
  const context = page.context();
  await context.route("http://assistant.localhost/", (r) =>
    r.fulfill({ contentType: "text/html", body: "<p>Tool</p>" }),
  );
  await page.goto("http://assistant.localhost/");
  const connected = async (path: string) => {
    const [shop] = await Promise.all([
      context.waitForEvent("page"),
      page.evaluate((url) => void window.open(url), new URL(path, baseURL).href),
    ]);
    await shop.waitForURL(`**${path.split("?")[0]}*`);
    const linked = await shop.evaluate(() => window.opener !== null);
    await shop.close();
    return linked;
  };
  expect(await connected("/?gtm_debug=1")).toBe(true);
  expect(await connected("/product/sample-silicone-phone-case?gtm_debug=1")).toBe(true);
  expect(await connected("/")).toBe(false);
  expect(await connected("/admin/login?gtm_debug=1")).toBe(false);
});

test("no cookie message: tags load on the first visit, and Cookie settings stops them", async ({ page }) => {
  const asked: string[] = [];
  await page.route(/googletagmanager\.com|facebook\.net/, (r) => {
    asked.push(r.request().url());
    return r.abort();
  });
  const saved = () => page.evaluate(() => ["sm_consent", "sm_consent_customer"].map((k) => localStorage.getItem(k)));
  for (const path of ["/", "/product/sample-silicone-phone-case", "/checkout"]) {
    asked.length = 0;
    await page.goto(path);
    await expect.poll(() => asked.length).toBeGreaterThan(0);
    await expect(page.getByRole("dialog", { name: "Cookie preferences" })).toHaveCount(0);
  }
  expect(await saved()).toEqual(["granted", "granted"]);
  await page.goto("/");
  await page.getByRole("button", { name: "Cookie settings" }).click();
  await expect.poll(saved).toEqual(["denied", "denied"]);
  await page.waitForLoadState("load");
  asked.length = 0;
  await page.goto("/product/sample-silicone-phone-case");
  await page.waitForLoadState("networkidle");
  expect(asked).toEqual([]);
});
