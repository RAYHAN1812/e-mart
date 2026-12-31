import { expect, test, type Locator, type Page } from "@playwright/test";
import { ensureStaff, newPhone, orderFromCard, query, staffSignIn } from "./staff";

/** On product pages and cards অর্ডার করুন goes to /checkout; on landing pages the form is on the same page. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DATA || !process.env.E2E_DB_URL, "Needs the local stack");
test.setTimeout(90_000);

const OWNER = "e2e-inline-owner@pasara.local";
const PRODUCT = "/product/sample-steel-water-bottle";
const confirm = (at: Locator | Page) => at.getByRole("button", { name: /^অর্ডার নিশ্চিত করুন/ });
const amount = (n: number) => `৳${n.toLocaleString("en-IN")}`;

async function fill(at: Locator | Page, prefix: string, phone: string, zone = /ঢাকার বাইরে/) {
  await at.locator(`#${prefix}-name`).fill("E2E Inline");
  await at.locator(`#${prefix}-phone`).fill(phone);
  await at.locator(`#${prefix}-address`).fill("House 7, Road 8, Rajshahi");
  await at.getByRole("radio", { name: zone }).check();
}
const orders = (phone: string) =>
  query(
    `select o.id, o.number, o.subtotal::int subtotal, o.delivery_fee::int fee, o.grand_total::int total, o.status,
       o.attribution->>'source' source, i.quantity, i.variant_title title, i.product_name product
     from public.orders o join public.order_items i on i.order_id = o.id where o.phone = $1`,
    [phone],
  );
const drafts = (phone: string) =>
  query("select status, source, order_id from public.checkout_drafts where phone = $1", [phone]);
/** The saved order, on its own page. */
async function success(page: Page, phone: string) {
  const box = page.locator("[data-order-success]:visible");
  await expect(box).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/\/order-success\/\d+$/);
  await expect(box).toBeInViewport();
  const [order, ...more] = await orders(phone);
  expect(more).toHaveLength(0);
  await expect(box).toContainText("আপনার অর্ডারটি সফলভাবে গ্রহণ করা হয়েছে!");
  await expect(box).toContainText(new RegExp(`অর্ডার নম্বর: #?${order.number}`));
  await expect(box).toContainText(amount(order.total / 100));
  await expect(page.locator("form").filter({ has: page.getByLabel(/আপনার নাম/) })).toHaveCount(0);
  return order;
}
const count = (page: Page, event: string) =>
  page.evaluate(
    (name) =>
      ((window as unknown as { dataLayer?: { event?: string }[] }).dataLayer ?? []).filter((e) => e.event === name)
        .length,
    event,
  );
const purchases = (page: Page) => count(page, "purchase");

test("product page: the order button goes to the checkout, and the order is confirmed there", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
  page.on("pageerror", (e) => problems.push(e.message));
  await page.goto(PRODUCT);
  await expect(page.locator("#co-name")).toHaveCount(0);
  await page.getByRole("button", { name: "অর্ডার করুন", exact: true }).first().click();
  await expect(page).toHaveURL(/\/checkout\?now=1$/);
  expect(await count(page, "add_to_cart")).toBe(1);
  const form = page.locator("main");
  await expect(form.getByRole("heading", { level: 1, name: "চেকআউট" })).toBeInViewport();
  await expect(form.locator("#co-name")).toBeVisible();

  // Nothing is sent while something is missing.
  await confirm(form).click();
  await expect(form.getByText("আপনার নাম লিখুন", { exact: true })).toBeVisible();
  const phone = newPhone("017");
  await fill(form, "co", "0123");
  await confirm(form).click();
  await expect(form.getByText("সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)")).toBeVisible();
  await form.locator("#co-phone").fill(phone);

  const line = async (name: RegExp) => (await form.locator("dl > div", { hasText: name }).last().innerText()).trim();
  await expect(form.locator("dl")).toContainText("পণ্যের মূল্য");
  await expect(form.locator("dl")).toContainText("সর্বমোট");
  const one = await line(/সর্বমোট/);
  await form.getByRole("button", { name: "পরিমাণ বাড়ান" }).click();
  await expect.poll(() => line(/সর্বমোট/)).not.toBe(one);
  await expect(form.locator("[aria-busy=true]")).toHaveCount(0);
  // Two quick presses are one order.
  await confirm(form).dblclick();
  const order = await success(page, phone);
  expect(order).toMatchObject({ quantity: 2, source: "buy_now", status: "pending" });
  expect(order.total).toBe(order.subtotal + order.fee);
  await expect.poll(() => purchases(page)).toBe(1);
  // The checkout is gone from the browser's history, and back and forward don't count the sale again.
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`${PRODUCT}$`));
  await page.goForward();
  await success(page, phone);
  await page.waitForTimeout(500);
  expect(await purchases(page)).toBe(1);
  await page.reload();
  await success(page, phone);
  await page.waitForTimeout(500);
  expect(await purchases(page)).toBe(0);
  // The details page of the same order doesn't count the sale again.
  await page.goto((await page.getByRole("link", { name: "আমার অর্ডার দেখুন" }).getAttribute("href"))!);
  await expect(page.getByText(new RegExp(`অর্ডার নম্বর: #?${order.number}`))).toBeVisible();
  expect(await purchases(page)).toBe(0);
  expect(problems).toEqual([]);
});

test("product card: the order button goes to the checkout; leaving it is an incomplete order, finishing it closes that one", async ({
  page,
}) => {
  await orderFromCard(page);
  await expect(page).toHaveURL(/\/checkout\?now=1$/);
  await expect(page.getByRole("dialog", { name: "চেকআউট" })).toHaveCount(0);
  const form = page.locator("main");
  // Outside Dhaka is the first choice, and no line about the policies stands under the button.
  await expect(form.getByRole("radio").first()).toHaveAccessibleName(/ঢাকার বাইরে/);
  await expect(form.locator("[data-co=terms]")).toHaveCount(0);
  const phone = newPhone("018");
  await fill(form, "co", phone);
  await expect.poll(async () => (await drafts(phone)).map((d) => d.status)).toEqual(["open"]);
  expect(await orders(phone)).toHaveLength(0);

  // Changing something updates the same record.
  await form.locator("#co-address").fill("House 9, Road 9, Rajshahi");
  await page.waitForTimeout(2_000);
  expect(await drafts(phone)).toHaveLength(1);
  await expect(form.locator("[aria-busy=true]")).toHaveCount(0);
  await confirm(form).click();
  const order = await success(page, phone);
  await expect
    .poll(async () => drafts(phone))
    .toEqual([{ status: "converted", source: "buy_now", order_id: order.id }]);
});

test("landing page of a product made in the editor: pack, order and thank-you in the page's own words", async ({
  page,
  browser,
}, info) => {
  test.skip(info.project.name !== "desktop", "Orders on a computer and on a phone by itself");
  test.setTimeout(150_000);
  const slug = `e2e-inline-${Date.now().toString(36)}`;
  const name = `E2E made here ${slug.slice(-5)}`;
  await ensureStaff({ [OWNER]: "super_admin" });
  await staffSignIn(page, OWNER);
  page.on("dialog", (d) => void d.accept());
  try {
    await page.goto("/admin/landing-pages/new");
    await page.getByRole("radio", { name: "Create a new product for this page" }).click();
    await page.locator("#np-name").fill(name);
    await page.locator("#np-cat").selectOption({ index: 1 });
    await page.locator("#np-price").fill("500");
    await page.getByRole("button", { name: /^Create product/ }).click();
    await expect(page.locator("#np-name")).toHaveCount(0);
    await page.locator("#lp-title").fill("E2E inline");
    await page.locator("#lp-slug").fill(slug);
    await page.locator("#lp-hero-title").fill("E2E inline headline");
    await page.getByRole("button", { name: /^Packs/ }).click();
    const packs = page.locator("[data-pack]");
    for (const [n, title, quantity, price] of [
      [0, "E2E one", "1", "500"],
      [1, "E2E three", "3", "1350"],
      [2, "E2E free pack", "2", "950"],
    ] as const) {
      await page.getByRole("button", { name: "Add pack" }).click();
      await packs.nth(n).getByLabel("Title").fill(title);
      await packs.nth(n).getByLabel("Quantity (pieces)").fill(quantity);
      await packs
        .nth(n)
        .getByLabel(/^Selling price/)
        .fill(price);
    }

    await page.getByLabel("Free delivery for pack 3").check();
    await page.getByLabel("Use own delivery charges on this page").check();
    await page.getByLabel(/^Inside Dhaka/).fill("0");
    await page.getByLabel(/^Outside Dhaka/).fill("55");
    await page.getByLabel(/^Text when delivery is free/).fill("E2E free");
    await page.getByLabel(/^Delivery text under/).fill("E2E delivery words");

    // Saved is not published: staff read that in words, and visitors get nothing yet.
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.waitForURL(/landing-pages\/[0-9a-f-]{36}/);
    const editor = page.url();
    await expect(page.getByText("Your changes are saved, but this page is not online yet.")).toBeVisible();
    expect((await page.request.get(`/lp/${slug}`)).status()).toBe(404);
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "Visitors see it now" })).toBeVisible({ timeout: 15_000 });
    // A missing address is remembered for five seconds.
    await expect
      .poll(async () => (await page.request.get(`/lp/${slug}`)).status(), { timeout: 10_000, intervals: [1000] })
      .toBe(200);

    for (const width of [1366, 390]) {
      const ctx = await browser.newContext({ viewport: { width, height: 844 } });
      const guest = await ctx.newPage();
      await guest.goto(`/lp/${slug}`);
      const url = guest.url();
      const form = guest.locator("#order");
      await expect(guest.locator("#order")).toHaveCount(1);
      // Looking at the page is not a checkout yet.
      await expect.poll(() => count(guest, "view_landing_page")).toBe(1);
      expect(await count(guest, "view_item")).toBe(1);
      await expect(form.locator("dl")).toBeVisible();
      expect(await count(guest, "begin_checkout")).toBe(0);
      expect(await count(guest, "add_to_cart")).toBe(0);
      await form.getByRole("button", { name: /E2E three/ }).click();
      await guest.evaluate(() => window.scrollTo(0, 0));
      await guest.locator('a[href="#order"]').filter({ visible: true }).first().click();
      await expect(form).toBeInViewport();
      await expect.poll(() => form.evaluate((e) => Math.abs(e.getBoundingClientRect().top) < 200)).toBe(true);
      expect(guest.url()).toBe(url);
      await expect(form.getByRole("heading", { name: "চেকআউট" })).toHaveCount(1);
      await expect(form.getByRole("button", { name: /E2E three/ })).toHaveAttribute("aria-pressed", "true");
      await expect.poll(() => count(guest, "begin_checkout")).toBe(1);
      expect(await count(guest, "select_item")).toBe(1);
      const added = await guest.evaluate(() =>
        (
          window as unknown as { dataLayer: { event?: string; ecommerce?: { value: number; num_items: number } }[] }
        ).dataLayer
          .filter((e) => e.event === "add_to_cart" || e.event === "begin_checkout")
          .map((e) => [e.event, e.ecommerce!.value, e.ecommerce!.num_items]),
      );
      expect(added).toEqual([
        ["add_to_cart", 1350, 3],
        ["begin_checkout", 1350, 3],
      ]);
      for (const text of ["অর্ডার সারাংশ", "E2E delivery words"]) await expect(form.getByText(text)).toBeVisible();
      await expect(form.getByRole("radio").first()).toHaveAccessibleName(/ঢাকার বাইরে/);
      // The page's own charges: free inside Dhaka in staff's words, ৳55 elsewhere.
      await form.getByRole("radio", { name: /ঢাকার ভিতরে.*E2E free/ }).check();
      await expect(form.locator("dl")).toContainText("E2E free");
      await expect(confirm(form)).toContainText("৳1,350");
      // Wrong and missing details are named in Bangla and nothing is sent.
      await form.locator("#co-phone").fill("0171");
      await confirm(form).click();
      for (const text of ["আপনার নাম লিখুন", /সঠিক মোবাইল নম্বর দিন/, "আপনার সম্পূর্ণ ঠিকানা লিখুন"])
        await expect(form.getByText(text)).toBeVisible();
      await form.getByLabel("ডেলিভারি নোট (ঐচ্ছিক)").fill("E2E call first");
      const phone = newPhone(width > 1000 ? "019" : "016");
      await fill(form, "co", phone);
      // A refresh loses neither the pack nor what was typed.
      await guest.reload();
      await expect(form.locator("#co-phone")).toHaveValue(phone);
      await expect(form.locator("#co-address")).toHaveValue("House 7, Road 8, Rajshahi");
      await expect(form.getByRole("button", { name: /E2E three/ })).toHaveAttribute("aria-pressed", "true");
      await expect(form.locator("dl")).toContainText("৳1,350");
      await expect(form.locator("dl")).toContainText("৳55");
      // The pack with free delivery takes the charge away, and going back brings it back.
      const free = form.getByRole("button", { name: /E2E free pack/ });
      await expect(free).toContainText("E2E free");
      await free.click();
      await expect(form.locator("dl")).toContainText("E2E free ৳0");
      await expect(confirm(form)).toContainText("৳950");
      await form.getByRole("button", { name: /E2E three/ }).click();
      await expect(confirm(form)).toContainText("৳1,405");
      await expect(form.locator("#co-note")).toHaveValue("E2E call first");
      // Left like this it is an unfinished checkout of this page, not an order.
      const [unfinished] = await query(
        "select status, note, attribution->>'landing_page_id' page from public.checkout_drafts where phone = $1",
        [phone],
      );
      expect(unfinished).toEqual({ status: "open", note: "E2E call first", page: editor.split("/").pop() });
      expect(await orders(phone)).toHaveLength(0);
      expect(await purchases(guest)).toBe(0);
      await expect(form.locator("[aria-busy=true]")).toHaveCount(0);
      await confirm(form).click();
      const order = await success(guest, phone);
      expect(order).toMatchObject({
        product: name,
        title: "E2E three",
        quantity: 3,
        subtotal: 135_000,
        fee: 5_500,
        total: 140_500,
        source: `landing:${slug}`,
      });
      expect(await drafts(phone)).toEqual([{ status: "converted", source: `landing:${slug}`, order_id: order.id }]);
      await expect.poll(() => purchases(guest)).toBe(1);
      expect(await guest.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
      await ctx.close();

      await page.goto(`/admin/orders?q=${phone}`);
      await expect(page.getByText(order.number).filter({ visible: true }).first()).toBeVisible();
      await page.goto(`/admin/orders/${order.number}`);
      const main = page.locator("main");
      for (const text of ["E2E Inline", phone, "House 7, Road 8, Rajshahi", "E2E three", "৳1,350"])
        await expect(main.getByText(text).filter({ visible: true }).first(), text).toBeVisible();
    }

    // Delete is in the top right corner of the editor on every screen, asks first, and takes the page away.
    await page.goto(editor);
    const remove = page.getByRole("button", { name: "Delete landing page" });
    await expect(remove).toBeVisible();
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 844 });
      const bar = (await page.locator("form > div.sticky").boundingBox())!;
      const button = (await remove.boundingBox())!;
      expect(bar.x + bar.width - (button.x + button.width)).toBeLessThan(24);
      expect(button.y - bar.y).toBeLessThan(24);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    }
    await remove.click();
    const question = page.getByRole("alertdialog", { name: /Delete this landing page for good/ });
    await question.getByRole("button", { name: "Cancel" }).click();
    await remove.click();
    await question.getByRole("button", { name: "Delete" }).click();
    await page.waitForURL(/\/admin\/landing-pages$/);
    expect(await query("select 1 from public.landing_pages where slug = $1", [slug])).toHaveLength(0);
    // Its orders stay.
    expect(
      await query("select 1 from public.orders where attribution->>'source' = $1", [`landing:${slug}`]),
    ).toHaveLength(2);
  } finally {
    await query("delete from public.landing_pages where slug = $1", [slug]);
    await query("update public.products set status = 'draft' where name = $1", [name]);
  }
});
