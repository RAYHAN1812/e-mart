import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { query } from "./staff";

test.skip(!process.env.E2E_DATA || !process.env.E2E_DB_URL, "Needs sample data and E2E_DB_URL");

const phone = () => `017${String(Date.now()).slice(-8)}`;

async function fillAddress(page: Page, prefix = "co") {
  await page.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  await page.locator(`#${prefix}-address`).fill("House 10, Road 5, Dhanmondi");
}

test("guest checks out with cash on delivery and sees the confirmation", async ({ page }) => {
  await page.goto("/product/sample-silicone-phone-case?utm_source=e2e");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/cart");
  await expect(page.getByText("Sample silicone phone case").first()).toBeVisible();
  await page.getByRole("link", { name: "চেকআউট করুন" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "চেকআউট" })).toBeVisible();
  // Outside Dhaka is chosen by default; there is no email field and no payment section.
  await expect(page.getByRole("radio", { name: /ঢাকার বাইরে/ })).toBeChecked();
  await expect(page.locator("#co-email")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "পেমেন্ট" })).toHaveCount(0);
  const p = phone();
  await page.locator("#co-name").fill("E2E Customer");
  await page.locator("#co-phone").fill(p);
  await fillAddress(page);
  await expect(page.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  // The confirmation has its own address with the order number, and a refresh keeps it.
  const done = page.locator("[data-order-success]:visible");
  await expect(done).toBeVisible({ timeout: 20_000 });
  const [{ number }] = await query("select number from orders where phone = $1", [p]);
  await expect(done.getByRole("heading", { name: /সফলভাবে গ্রহণ করা হয়েছে/ })).toBeVisible();
  await expect(done).toContainText(new RegExp(`অর্ডার নম্বর: #?${number}`));
  await expect(page).toHaveURL(new RegExp(`/order-success/${number}$`));
  await expect(page.locator("#co-name")).toHaveCount(0);
  await page.reload();
  await expect(done).toContainText(new RegExp(`অর্ডার নম্বর: #?${number}`));
  expect(await query("select 1 from orders where phone = $1", [p])).toHaveLength(1);
  // Its button opens this order's own page.
  await done.getByRole("link", { name: "আমার অর্ডার দেখুন" }).click();
  await expect(page).toHaveURL(new RegExp(`/order/${number}$`));
  await expect(page.getByText(new RegExp(`অর্ডার নম্বর: #?${number}`)).filter({ visible: true })).toBeVisible();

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

test("অর্ডার করুন goes to the checkout with only that product, priced for outside Dhaka, and +/− recalculates", async ({
  page,
}) => {
  await page.goto("/product/sample-steel-water-bottle");
  await page.getByRole("button", { name: "অর্ডার করুন" }).first().click();
  await expect(page).toHaveURL(/\/checkout\?now=1$/);
  await expect(page.locator("#co-name")).toBeVisible();
  await expect(page.getByText("Sample steel water bottle").first()).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("pasara.cart.v1"))).toBeNull();
  await page.getByRole("radio", { name: /ঢাকার বাইরে/ }).check();
  await expect(page.locator("select[id^=co-], #co-coupon")).toHaveCount(0);
  await expect(page.getByText("৳100").first()).toBeVisible();
  const total = page.locator("dd").last();
  const before = await total.textContent();
  await page.getByRole("button", { name: "পরিমাণ বাড়ান" }).click();
  await expect(total).not.toHaveText(before!);
});

test("pressing the order button before the total is known asks to press again, and places one order", async ({
  page,
}) => {
  await page.goto("/product/sample-steel-water-bottle");
  await page.getByRole("button", { name: "অর্ডার করুন" }).first().click();
  await expect(page.getByText("Sample steel water bottle").first()).toBeVisible();
  const buyer = phone();
  await page.locator("#co-name").fill("Quick Buyer");
  await page.locator("#co-phone").fill(buyer);
  await page.locator("#co-address").fill("House 5, Road 6, Dhanmondi");
  await page.waitForTimeout(1_500); // the typed details are saved by now, so the next request is the total
  // A slow network. Saving the typed details takes longest, and the total must not wait for it.
  await page.route("**/checkout**", async (r) => {
    const saving = r.request().postData()?.includes("draftKey");
    if (r.request().method() === "POST") await new Promise((ok) => setTimeout(ok, saving ? 5_000 : 1_000));
    await r.fallback().catch(() => {});
  });
  await page.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  const order = page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ });
  await order.click();
  const note = page.locator("main").getByRole("alert").filter({ hasText: /./ });
  await expect(note).toHaveText(/মোট দাম হিসাব হচ্ছে/);
  await expect(note).toHaveText(/^মোট ৳[\d,]+। অর্ডার নিশ্চিত করতে আবার চাপুন।$/, { timeout: 4_000 });
  await order.click();
  await expect(page.locator("[data-order-success]:visible")).toBeVisible({ timeout: 20_000 });
  expect(await query("select 1 from orders where phone = $1", [buyer])).toHaveLength(1);
});

test("the old /order page goes to /checkout", async ({ page }) => {
  await page.goto("/order?buy=x");
  await expect(page).toHaveURL(/\/checkout$/);
});

test("a lost connection while the total loads keeps everything the shopper typed", async ({ page }) => {
  await page.goto("/product/sample-steel-water-bottle");
  await page.getByRole("button", { name: "অর্ডার করুন" }).first().click();
  await expect(page.getByText("Sample steel water bottle").first()).toBeVisible();
  await page.locator("#co-name").fill("Weak Signal");
  await page.locator("#co-phone").fill(phone());
  // The phone loses its signal: every request to the shop fails.
  await page.route("**/checkout**", (r) => (r.request().method() === "POST" ? r.abort() : r.fallback()));
  await fillAddress(page);
  await expect(page.getByText("মোট দাম আনা যাচ্ছে না। আবার চেষ্টা করা হচ্ছে…")).toBeVisible();
  await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect(page.getByText(/ইন্টারনেট সংযোগে সমস্যা হয়েছে/)).toBeVisible();
  await expect(page.locator("#co-name")).toHaveValue("Weak Signal");
  // The signal comes back: the total appears by itself, for the area chosen meanwhile.
  await page.unroute("**/checkout**");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();
  await expect(page.locator("#co-address")).toHaveValue("House 10, Road 5, Dhanmondi");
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
  await expect(lineTotal).toHaveText(/৳/);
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
  // Products are prerendered at build, so use a fresh clone (new slug) that no cached page can hide.
  const src = isMobile ? "sample-true-wireless-earbuds" : "sample-travel-backpack";
  const slug = `pkg-test-${isMobile ? "m" : "d"}-${Date.now()}`;
  const db = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await db.connect();
  await db.query("create temp table tp as select * from products where slug = $1", [src]);
  await db.query("update tp set id = gen_random_uuid(), slug = $1, package_select = true", [slug]);
  await db.query("alter table tp drop column search_vector, drop column public_id");
  const cols = (
    await db.query(
      "select column_name from information_schema.columns where table_name = 'tp' and table_schema like 'pg_temp%' order by ordinal_position",
    )
  ).rows
    .map((r) => `"${r.column_name}"`)
    .join(",");
  await db.query(`insert into products (${cols}) select ${cols} from tp`);
  await db.query(
    `insert into product_variants (product_id, title, price, compare_at_price, is_default, is_active, position, sku)
     select p.id, v.title, v.price, v.compare_at_price, v.is_default, true, v.position, v.sku || '-' || $2::text
     from product_variants v, products p where v.product_id = (select id from products where slug = $1) and p.slug = $2`,
    [src, slug],
  );
  await db.query(
    `insert into product_variants (product_id, title, price, is_active, position, sku)
     select id, 'E2E family pack', 123400, true, 99, 'e2e-' || $1::text from products where slug = $1`,
    [slug],
  );
  await db.query(
    `insert into inventory_levels (variant_id, on_hand)
     select v.id, 50 from product_variants v join products p on p.id = v.product_id where p.slug = $1`,
    [slug],
  );
  await db.query(
    `update product_variants v set options = jsonb_build_object('_note', 'Best for a small family', '_badge', 'Best Family Choice')
     from products p where p.id = v.product_id and p.slug = $1`,
    [slug],
  );
  try {
    await page.goto(`/product/${slug}`);
    await expect(page.getByText("প্যাকেজ নির্বাচন করুন *").first()).toBeVisible();
    const order = page.getByRole("button", { name: "অর্ডার করুন" }).first();
    await expect(page.getByText("Best for a small family").first()).toBeVisible();
    await expect(page.getByText("Best Family Choice").first()).toBeVisible();
    // No price is shown and nothing is pre-selected; the heading isn't repeated (only the phone's buy bar has the words).
    await expect(page.getByText("প্যাকেজ নির্বাচন করুন", { exact: true })).toHaveCount(1);
    // Ordering without a package is refused with a Bangla message and stays on the product page.
    // (Retry until the page has hydrated.)
    await expect(async () => {
      await order.click();
      await expect(page.getByRole("alert").filter({ hasText: "অর্ডার করার আগে একটি প্যাকেজ নির্বাচন করুন।" })).toBeVisible({
        timeout: 1000,
      });
    }).toPass();
    await expect(page).not.toHaveURL(/\/checkout/);
    // Retry the click until the page has hydrated.
    await expect(async () => {
      await page.getByRole("radio").first().click();
      await expect(page.getByText("প্যাকেজ নির্বাচন করুন", { exact: true })).toHaveCount(0, { timeout: 1000 });
    }).toPass();
    if (isMobile) {
      // On a phone: picture, name, details, then the package heading with its packages right below.
      const tops = [];
      for (const part of [
        page.locator("main .order-1").first(),
        page.getByRole("heading", { level: 1 }),
        page.getByRole("tab", { name: "পণ্যের বিস্তারিত" }),
        page.getByText("প্যাকেজ নির্বাচন করুন *"),
        page.getByRole("radio").first(),
        order,
      ])
        tops.push(await part.evaluate((e) => e.getBoundingClientRect().top));
      expect(tops).toEqual([...tops].sort((a, b) => a - b));
    }
    // Not the first package: the checkout must get exactly the chosen one with its price.
    await page.getByRole("radio", { name: /E2E family pack/ }).click();
    await order.click();
    await expect(page).toHaveURL(/\/checkout\?now=1$/);
    await expect(page.locator("#co-name")).toBeVisible();
    await expect(page.getByText("সর্বমোট")).toBeVisible();
    const main = page.locator("main");
    await expect(main.getByText("E2E family pack").first()).toBeVisible();
    await expect(main.getByText("৳1,234").first()).toBeVisible();
    await expect(main.getByText("1", { exact: true }).first()).toBeVisible();
  } finally {
    await db.query("delete from products where slug = $1", [slug]);
    await db.end();
  }
});

test("only the package staff marked has free delivery: ৳0 in the total, on the order and in the purchase event", async ({
  browser,
}) => {
  const [v] = await query(
    `select v.id, v.product_id from product_variants v join products p on p.id = v.product_id
     where p.slug = 'sample-canvas-sneakers' and v.is_active order by v.title limit 1`,
  );
  await query(`update product_variants set options = options || '{"_free_delivery":"1"}' where id = $1`, [v.id]);
  try {
    const [plain] = await query(
      `select v.id, v.product_id from product_variants v join products p on p.id = v.product_id
       where p.slug = 'sample-steel-water-bottle'`,
    );
    for (const [chosen, free] of [
      [v, true],
      [plain, false],
    ] as const) {
      // One device can't order twice within seconds, so each order comes from its own.
      const page = await (await browser.newContext()).newPage();
      await page.goto("/");
      await page.evaluate((line) => localStorage.setItem("pasara.cart.v1", JSON.stringify([line])), {
        variantId: chosen.id as string,
        productId: chosen.product_id as string,
        quantity: 1,
      });
      await page.goto("/checkout");
      const p = phone();
      await page.locator("#co-name").fill("E2E Free");
      await page.locator("#co-phone").fill(p);
      await fillAddress(page);
      const totals = page.locator("dl");
      await expect(totals).toContainText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/);
      if (free) await expect(totals).toContainText("ফ্রি ডেলিভারি ৳0");
      else await expect(totals).not.toContainText("ফ্রি");
      await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
      const done = page.locator("[data-order-success]:visible");
      await expect(done).toBeVisible({ timeout: 20_000 });
      const [o] = await query(
        `select o.delivery_fee::int fee, o.subtotal::int subtotal, o.grand_total::int total, i.free_delivery
         from orders o join order_items i on i.order_id = o.id where o.phone = $1`,
        [p],
      );
      expect([o.free_delivery, o.fee === 0, o.total]).toEqual([free, free, o.subtotal + o.fee]);
      const sales = () =>
        page.evaluate(() =>
          (window as unknown as { dataLayer: { event?: string; ecommerce?: Record<string, unknown> }[] }).dataLayer
            .filter((e) => e.event === "purchase")
            .map((e) => [e.ecommerce!.shipping, e.ecommerce!.tax, e.ecommerce!.value]),
        );
      await expect.poll(sales).toEqual([[o.fee / 100, 0, o.subtotal / 100]]);
      await page.context().close();
    }
  } finally {
    await query(`update product_variants set options = options - '_free_delivery' where id = $1`, [v.id]);
  }
});
