import { expect, test, type Page } from "@playwright/test";
import { ensureStaff, picture, query, staffSignIn } from "./staff";

/** Admin → Landing pages: new kinds of sections, phone and computer design, the order form's look, and draft products. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });

const SLUG = `e2e-builder-${Date.now().toString(36)}`;
const OWNER = "e2e-builder-owner@pasara.local";
let id = "";
const bar = (page: Page) => page.locator("form", { has: page.locator("#lp-title") });
const button = (page: Page, name: string) => bar(page).getByRole("button", { name, exact: true });
const preview = (page: Page) => page.frameLocator('iframe[title="Live preview of the page"]');
const open = async (page: Page) => {
  await page.goto(`/admin/landing-pages/${id}`);
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
};
const publish = async (page: Page) => {
  await button(page, "Publish").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await expect(page.getByText("Draft not published")).toBeHidden();
};
async function visit(page: Page, width = 1366, path = `/lp/${SLUG}`) {
  const ctx = await page
    .context()
    .browser()!
    .newContext({ viewport: { width, height: 900 } });
  const guest = await ctx.newPage();
  const res = await guest.goto(path);
  return { guest, status: res!.status(), close: () => ctx.close() };
}
const add = async (page: Page, what: string) => {
  await page.getByLabel("Section to add").selectOption(what);
  await page.getByRole("button", { name: "Add", exact: true }).click();
};
const noSideways = (guest: Page) =>
  guest.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const wipe = () => query("delete from public.landing_pages where slug like $1", ["e2e-builder%"]);

test.beforeAll(async () => {
  await wipe();
  await ensureStaff({ [OWNER]: "super_admin" });
});
test.afterAll(async () => {
  await wipe();
});
test.setTimeout(60_000);
test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await staffSignIn(page, OWNER);
});

test("new sections: rows are added, copied, moved and removed, and visitors see the result", async ({ page }) => {
  await page.goto("/admin/landing-pages/new");
  const [product] = await query("select id from public.products where slug = 'sample-table-lamp'");
  await page.locator("#lp-product").selectOption(product.id);
  await page.locator("#lp-title").fill("E2E builder");
  await page.locator("#lp-slug").fill(SLUG);
  await page.locator("#lp-hero-title").fill("Builder headline");
  await button(page, "Save draft").click();
  await page.waitForURL(/landing-pages\/[0-9a-f-]{36}/);
  id = page.url().match(/[0-9a-f-]{36}/)![0];
  await open(page);

  await add(page, "specs");
  await page.getByRole("button", { name: "Add specification" }).click();
  await page.getByLabel("Name, specification 1").fill("Weight");
  await page.getByLabel("Value, specification 1").fill("250");
  await page.getByLabel("Unit (optional), specification 1").fill("g");
  await page.getByRole("button", { name: "Duplicate specification 1" }).click();
  await page.getByLabel("Name, specification 2").fill("Height");
  await page.getByRole("button", { name: "Move specification 2 up" }).click();
  await page.getByRole("button", { name: "Add specification" }).click();
  await page.getByLabel("Name, specification 3").fill("Remove me");
  const specs = preview(page).locator('[data-section="specs"]');
  await expect(specs).toContainText(/Height[\s\S]*250[\s\S]*Weight[\s\S]*250/);
  await page.getByRole("button", { name: "Delete specification 3" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(specs).not.toContainText("Remove me");

  await add(page, "box");
  await page.getByRole("button", { name: "Add item" }).click();
  await page.getByLabel("Item name, item 1").fill("Lamp body");
  await page.getByLabel("Quantity, item 1").fill("2");
  await page
    .getByTestId(/^item-upload-/)
    .last()
    .setInputFiles(await picture(page, "teal"));
  await expect(preview(page).locator('[data-section="box"] img')).toBeVisible({ timeout: 15_000 });

  await add(page, "ready:how-to-order");
  await expect(preview(page).locator('[data-section="steps"]')).toContainText("ফর্ম পূরণ করুন");

  await add(page, "compare");
  await page.getByRole("button", { name: "Add this page’s product" }).click();
  await page.getByRole("button", { name: "Add column" }).click();
  await page.getByLabel("Name of column 2").fill("Other lamp");
  await page.getByRole("button", { name: "Add row" }).click();
  await page.getByLabel("Name of row 1").fill("Dimmer");
  await page.getByLabel("Row 1, column 1").fill("yes");
  await page.getByLabel("Row 1, column 2").fill("Only two steps");
  // The cells move together with their column.
  await page.getByRole("button", { name: "Move column 2 up" }).click();
  await expect(page.getByLabel("Row 1, column 1")).toHaveValue("Only two steps");
  await publish(page);

  // The address for customers is shown, copied and opened: the published page itself, not the preview.
  const link = page.getByRole("group", { name: "Public link" });
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await link.getByRole("button", { name: "Copy Link" }).click();
  await expect(link.getByRole("button", { name: "Copied" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toMatch(new RegExp(`^https?://[^/]+/lp/${SLUG}$`));
  await expect(link.getByText(copied)).toBeVisible();
  const [opened] = await Promise.all([
    page.context().waitForEvent("page"),
    link.getByRole("link", { name: "Open Published Page" }).click(),
  ]);
  await expect(opened).toHaveURL(copied);
  await expect(opened.locator(".lp-root")).toBeVisible();
  await opened.close();

  for (const width of [1366, 390]) {
    const v = await visit(page, width);
    expect(v.status).toBe(200);
    await expect(v.guest.locator('[data-section="specs"]')).toContainText(/Height[\s\S]*Weight/);
    await expect(v.guest.locator('[data-section="box"]')).toContainText("Lamp body");
    await expect(v.guest.locator('[data-section="steps"]')).toContainText("পণ্য বুঝে নিন");
    const table = v.guest.locator('[data-section="compare"]');
    await expect(table).toContainText("Other lamp");
    await expect(table).toContainText("Only two steps");
    expect(await noSideways(v.guest)).toBeLessThanOrEqual(0);
    await v.close();
  }
});

test("a section looks different on phones and computers, in the preview and for visitors", async ({ page }) => {
  await open(page);
  await add(page, "split");
  const row = page.locator('li[data-section="split"]');
  await row.getByLabel("Picture or video beside text heading", { exact: true }).fill("E2E split");
  const box = row.getByRole("group", { name: "Phone and computer design" });
  await box.getByLabel("Space inside, top").fill("11");
  await box.getByRole("button", { name: "Computer", exact: true }).click();
  await box.getByLabel("Space inside, top").fill("99");
  await box.getByLabel("Background colour on computers").first().click();
  await publish(page);
  const at = async (width: number) => {
    const v = await visit(page, width);
    const top = await v.guest
      .locator('[data-section="split"]')
      .first()
      .evaluate((e) => getComputedStyle(e).paddingTop);
    expect(await noSideways(v.guest)).toBeLessThanOrEqual(0);
    await v.close();
    return top;
  };
  expect([await at(390), await at(1366)]).toEqual(["11px", "99px"]);
});

test("order form: staff change its texts, order and look, and an order still goes through", async ({ page }) => {
  await open(page);
  const card = page.locator("#card-order");
  await card.getByLabel("Form heading", { exact: true }).fill("E2E checkout");
  await card.getByLabel("Name: label").fill("E2E name");
  await card.getByLabel("Text of the button that places the order").fill("E2E order now");
  await card.getByLabel("Ask for an email (optional for the customer)").check();
  await card.getByRole("button", { name: "Move Phone number up" }).click();
  await card.getByLabel("Height of boxes").fill("61");
  await card.getByLabel("Order summary on computers").selectOption("side");
  await page.getByLabel("Round WhatsApp button").selectOption("right");
  const form = preview(page).locator(".lp-checkout");
  await expect(form).toContainText("E2E checkout");
  await expect(form.locator("button[type=submit]")).toContainText("E2E order now");
  // The preview shows the real form but never orders.
  const count = async () =>
    Number(
      (await query("select count(*) n from public.orders where attribution->>'source' = $1", [`landing:${SLUG}`]))[0]!
        .n,
    );
  const before = await count();
  await form.locator("button[type=submit]").click();
  await expect(form).toContainText("Preview only: no order was placed.");
  expect(await count()).toBe(before);
  await publish(page);

  const v = await visit(page, 390);
  const co = v.guest.locator("#order");
  const top = async (sel: string) => (await co.locator(sel).boundingBox())!.y;
  // The form arrives a moment after the page.
  await expect(co.locator("#co-name")).toBeVisible();
  expect(await top("#co-phone")).toBeLessThan(await top("#co-name"));
  expect((await co.locator("#co-name").boundingBox())!.height).toBe(61);
  await expect(co).toContainText("E2E name");
  await expect(co.locator("#co-email")).toBeVisible();
  // Without a WhatsApp number there is no button that leads nowhere.
  await expect(v.guest.locator("[data-wa-float]")).toHaveCount(0);
  expect(await noSideways(v.guest)).toBeLessThanOrEqual(0);
  await co.locator("#co-name").fill("E2E Builder");
  await co.locator("#co-phone").fill("01712345681");
  await co.locator("#co-address").fill("House 3, Road 4, Dhanmondi, Dhaka");
  await expect(co.locator("[aria-busy]")).toHaveAttribute("aria-busy", "false");
  await co.locator("button[type=submit]").click();
  await expect(v.guest.locator("[data-order-success]:visible")).toBeVisible({ timeout: 20_000 });
  expect(await count()).toBe(before + 1);
  await v.close();
});

test("labels, notices and messages: own words and look reach the preview, then visitors only after publishing", async ({
  page,
}) => {
  test.setTimeout(120_000);
  await open(page);
  const card = page.locator("#card-texts");
  const fold = (title: string) => card.locator(`[data-text-group="${title}"] > summary`).click();
  const field = (key: string) => card.locator(`#lt-${key}`);
  const look = async (key: string, colour: string, phone: number, computer: number) => {
    const row = card.locator(`[data-text=${key}]`);
    await row.locator("details > summary").click();
    await row
      .getByRole("textbox", { name: /Text colour/ })
      .last()
      .fill(colour);
    await row.getByLabel(/ mobile size$/).fill(String(phone));
    await row.getByLabel(/ desktop size$/).fill(String(computer));
  };
  await fold("Delivery areas and order summary");
  await field("sum_total").fill("E2E to pay");
  await look("sum_total", "#123456", 19, 31);
  await field("sum_subtotal").fill("");
  await field("sum_delivery").fill("E2E courier ({area})");
  await field("area_outside").fill("E2E far away");
  await fold("Under the order button");
  await field("co_terms").fill("E2E rules: {terms}.");
  await field("co_terms_link").fill("E2E terms");
  await fold("Messages while ordering");
  await field("err_phone").fill("E2E wrong number");
  // A message the customer needs goes back to the standard wording, where staff see it.
  await field("err_name").fill("");
  await field("err_name").blur();
  await expect(field("err_name")).toHaveValue("আপনার নাম লিখুন");
  await fold("Order bar, WhatsApp and footer");
  await field("footer_copy").fill("E2E rights {brand}");
  await field("footer_privacy").fill("");
  await fold("After an order");
  await field("thanks_heading").fill("E2E thank you");
  await field("thanks_number").fill("E2E no. {number}");
  await field("thanks_status").fill("");
  // One label of the form gets its own look, on top of the look of all labels.
  await page.locator("[data-typo=co_label] > summary").click();
  await page.getByLabel("Order form: all field labels mobile size").fill("21");
  await page.locator("[data-typo=co_label_phone] > summary").click();
  await page.getByLabel("Order form: phone label mobile size").fill("13");

  const total = (at: ReturnType<typeof preview> | Page) => at.locator(".lp-checkout [data-lp=sum_total]");
  await expect(total(preview(page))).toContainText("E2E to pay");
  await expect(total(preview(page))).toHaveCSS("color", "rgb(18, 52, 86)");

  await button(page, "Save draft").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await page.reload();
  await expect(field("sum_total")).toHaveValue("E2E to pay");
  await expect(field("sum_subtotal")).toHaveValue("");
  // Visitors still have the standard words.
  let v = await visit(page, 390);
  await expect(total(v.guest)).toContainText("সর্বমোট");
  await v.close();

  const [before] = await query("select to_jsonb(p) - 'updated_at' p from products p where slug = 'sample-table-lamp'");
  await publish(page);
  v = await visit(page, 390);
  const co = v.guest.locator("#order");
  await expect(total(v.guest)).toContainText("E2E to pay");
  await expect(total(v.guest)).toHaveCSS("color", "rgb(18, 52, 86)");
  await expect(total(v.guest)).toHaveCSS("font-size", "19px");
  await expect(co.locator("label[for=co-name]")).toHaveCSS("font-size", "21px");
  await expect(co.locator("label[for=co-phone]")).toHaveCSS("font-size", "13px");
  await expect(co.locator("[data-lp=sum_subtotal]")).toHaveCount(0);
  await expect(co).toContainText("E2E courier (E2E far away)");
  await expect(co.locator("[data-co=terms]")).toHaveText("E2E rules: E2E terms.");
  await expect(co.locator("[data-co=terms] a")).toHaveAttribute("href", "/terms");
  await expect(v.guest.locator("[data-lp=footer]")).toContainText("E2E rights");
  await expect(v.guest.locator("[data-lp=footer]")).not.toContainText("Privacy");
  expect(await noSideways(v.guest)).toBeLessThanOrEqual(0);
  await v.guest.setViewportSize({ width: 1366, height: 900 });
  await expect(total(v.guest)).toHaveCSS("font-size", "31px");
  await v.guest.setViewportSize({ width: 390, height: 844 });

  await co.locator("#co-name").fill("E2E Words");
  await co.locator("#co-phone").fill("123");
  await co.locator("#co-address").fill("House 5, Road 6, Dhanmondi, Dhaka");
  await expect(co.locator("[aria-busy]")).toHaveAttribute("aria-busy", "false");
  await co.locator("button[type=submit]").click();
  await expect(co).toContainText("E2E wrong number");
  await co.locator("#co-phone").fill("01712345697");
  await co.locator("button[type=submit]").click();
  const done = v.guest.locator("[data-order-success]:visible");
  await expect(v.guest).toHaveURL(/\/order-success\/\d+$/, { timeout: 20_000 });
  await expect(done).toBeVisible({ timeout: 20_000 });
  await expect(done).toContainText("E2E thank you");
  await expect(done).toContainText(/E2E no\. \S+/);
  await expect(done).toContainText("E2E to pay");
  await expect(done.locator("[data-lp=thanks_status]")).toHaveCount(0);
  await v.close();
  // The product itself was never touched.
  const [after] = await query("select to_jsonb(p) - 'updated_at' p from products p where slug = 'sample-table-lamp'");
  expect(after).toEqual(before);

  await open(page);
  await fold("Delivery areas and order summary");
  await card.getByRole("button", { name: "Standard wording: Total" }).click();
  await expect(field("sum_total")).toHaveValue("সর্বমোট");
});

test("a page whose product is a draft opens for staff only", async ({ page }) => {
  const [draft] = await query(
    "select id, slug from public.products where status = 'draft' order by created_at desc limit 1",
  );
  test.skip(!draft, "Needs a draft product");
  const slug = `${SLUG}-draft`;
  await query(
    `insert into public.landing_pages (slug, title, headline, product_id, is_published, config)
     select $1, 'E2E draft product', 'Builder headline', $2, false, config from public.landing_pages where id = $3`,
    [slug, draft.id, id],
  );
  await page.goto(`/lp/${slug}?preview=1`);
  await expect(page.getByRole("heading", { name: "Builder headline" })).toBeVisible();
  await expect(page.getByText(/still a draft/i).first()).toBeVisible();
  expect(await page.locator('meta[name="robots"]').first().getAttribute("content")).toContain("noindex");
  // Looking at it published nothing.
  let v = await visit(page, 1366, `/lp/${slug}`);
  expect(v.status).toBe(404);
  await v.close();
  v = await visit(page, 1366, `/lp/${slug}?preview=1`);
  await expect(v.guest).toHaveURL(/login/);
  await v.close();
  v = await visit(page, 1366, `/product/${draft.slug}`);
  expect(v.status).toBe(404);
  await v.close();
  expect((await query("select status from public.products where id = $1", [draft.id]))[0]!.status).toBe("draft");
});
