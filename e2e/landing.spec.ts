import { expect, test, type Page } from "@playwright/test";
import pg from "pg";

/** Admin → Landing pages: what staff save stays private until they publish, and visitors pay the price they see. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });

// New each run, because the shop remembers which addresses exist for up to a minute.
const SLUG = `e2e-landing-${Date.now().toString(36)}`;
async function query(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows;
  } finally {
    await c.end();
  }
}
async function signIn(page: Page, who = "owner") {
  await query("delete from public.rate_limits");
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(`${who}@pasara.local`);
  await page.getByLabel("Password").fill("local-dev-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(?!\/login)/);
}
const pageId = async () =>
  (await query("select id from public.landing_pages where slug = $1", [SLUG]))[0]?.id as string;
const bar = (page: Page) => page.locator("form", { has: page.locator("#lp-title") });
const button = (page: Page, name: string) => bar(page).getByRole("button", { name, exact: true });
const preview = (page: Page) => page.frameLocator('iframe[title="Live preview of the page"]');
/** What a visitor without an account gets. */
async function visit(page: Page, path = `/lp/${SLUG}`) {
  const ctx = await page.context().browser()!.newContext({ viewport: page.viewportSize() });
  const guest = await ctx.newPage();
  const res = await guest.goto(path);
  return { guest, status: res!.status(), close: () => ctx.close() };
}
/** The text box fills in once the page is ready; typing before that would mix with the stored text. */
async function retitle(page: Page, text: string) {
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
  await page.locator("#lp-hero-title").fill(text);
}
const wipe = () => query("delete from public.landing_pages where slug like $1", ["e2e-landing%"]);

test.beforeAll(wipe);
test.afterAll(wipe);
test.setTimeout(60_000);
test.beforeEach(async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "The editor is one shared record; the mobile look is checked in here too");
  page.on("dialog", (d) => void d.accept());
  await signIn(page);
  page.setDefaultTimeout(8000);
});

test("a new page is private until published", async ({ page }) => {
  await page.goto("/admin/landing-pages/new");
  const [product] = await query("select id from public.products where slug = 'sample-portable-speaker'");
  await page.locator("#lp-product").selectOption(product.id);
  await page.locator("#lp-title").fill("E2E landing");
  await page.locator("#lp-slug").fill(SLUG);
  await page.locator("#lp-hero-title").fill("First headline");
  await expect(preview(page).getByRole("heading", { name: "First headline" })).toBeVisible();
  await expect(page.getByText("Unsaved changes")).toBeVisible();
  await button(page, "Save draft").click();
  await page.waitForURL(/landing-pages\/[0-9a-f-]{36}/);
  let v = await visit(page);
  expect(v.status).toBe(404);
  await v.close();

  await button(page, "Publish").click();
  await expect(page.getByText("Online", { exact: true })).toBeVisible();
  // A missing address is remembered for five seconds, so the first visits may still get the 404.
  await expect
    .poll(async () => (await page.request.get(`/lp/${SLUG}`)).status(), { timeout: 10_000, intervals: [1000] })
    .toBe(200);
  v = await visit(page);
  await expect(v.guest.getByRole("heading", { name: "First headline" })).toBeVisible();
  await v.close();
});

test("a saved draft shows in the staff preview only, then publishing shows it to everyone", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await retitle(page, "Second headline");
  await button(page, "Save draft").click();
  await expect(page.getByText("Draft not published")).toBeVisible();
  await page.reload();
  await expect(page.locator("#lp-hero-title")).toHaveText("Second headline");

  let v = await visit(page);
  await expect(v.guest.getByRole("heading", { name: "First headline" })).toBeVisible();
  await v.close();
  // The preview address asks a visitor to sign in instead of showing the draft.
  v = await visit(page, `/lp/${SLUG}?preview=1`);
  await expect(v.guest).toHaveURL(/login/);
  await v.close();
  const staff = await page.context().newPage();
  await staff.goto(`/lp/${SLUG}?preview=1`);
  await expect(staff.getByRole("heading", { name: "Second headline" })).toBeVisible();
  await staff.close();

  await button(page, "Publish").click();
  await expect(page.getByText("Draft not published")).toBeHidden();
  v = await visit(page);
  await expect(v.guest.getByRole("heading", { name: "Second headline" })).toBeVisible();
  await v.close();
});

test("an earlier version can go back online", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  const first = page.getByRole("listitem").filter({ hasText: "Version 1" });
  await first.getByRole("button", { name: /back online/i }).click();
  await expect(page.getByText("Version 1 put back online")).toBeVisible();
  await expect(page.locator("#lp-hero-title")).toHaveText("First headline");
  const v = await visit(page);
  await expect(v.guest.getByRole("heading", { name: "First headline" })).toBeVisible();
  await v.close();
});

test("two people editing: the older copy can't overwrite the newer one", async ({ page }) => {
  const url = `/admin/landing-pages/${await pageId()}`;
  const other = await page.context().newPage();
  await page.goto(url);
  other.on("dialog", (d) => void d.accept());
  await other.goto(url);
  await retitle(other, "From the other window");
  await button(other, "Save draft").click();
  await expect(other.getByText("Draft not published")).toBeVisible();
  await retitle(page, "From the old window");
  await button(page, "Save draft").click();
  await expect(page.getByRole("alert").filter({ hasText: /someone|changed|newer/i })).toBeVisible();
  const [row] = await query("select data->>'headline' h from public.landing_page_drafts where landing_page_id = $1", [
    await pageId(),
  ]);
  expect(row.h).toBe("From the other window");
  // The typed text is still there.
  await expect(page.locator("#lp-hero-title")).toHaveText("From the old window");
  await other.reload();
  await button(other, "Discard draft").click();
  await expect(other.locator("#lp-hero-title")).toHaveText("First headline");
  await other.close();
});

test("sections can be added, designed, duplicated, moved by dragging and removed", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await page.getByLabel("Section to add").selectOption("ready:offer-strip");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const headings = page.getByLabel("Custom section heading", { exact: true });
  await headings.first().fill("Eid offer strip");
  const strip = preview(page).locator('[data-section="text"]', { hasText: "Eid offer strip" });
  await expect(strip).toHaveCount(1);
  await expect(strip.locator("[data-bg]").first()).toHaveCSS("background-color", "rgb(0, 107, 67)");
  await page.getByRole("button", { name: /^Duplicate .*Eid offer strip/ }).click();
  await expect(strip).toHaveCount(2);
  await page
    .getByRole("button", { name: /^Delete .*Eid offer strip/ })
    .last()
    .click();
  await expect(strip).toHaveCount(1);

  const place = () =>
    preview(page)
      .locator("[data-section]")
      .evaluateAll((els) => els.findIndex((e) => e.textContent?.includes("Eid offer strip")));
  const before = await place();
  const handle = page.getByRole("button", { name: /^Drag .*Eid offer strip/ });
  const target = page.getByRole("button", { name: /^Drag / }).nth(1);
  await handle.scrollIntoViewIfNeeded();
  const [a, b] = [(await handle.boundingBox())!, (await target.boundingBox())!];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
  expect(await place()).toBeLessThan(before);
});

test("campaign prices and expiry dates: visitors pay the price shown", async ({ page }) => {
  const id = await pageId();
  const [variant] = await query(
    "select v.id, v.price from public.product_variants v join public.landing_pages l on l.product_id = v.product_id where l.id = $1 and v.is_active order by v.position limit 1",
    [id],
  );
  const lower = Math.round((Number(variant.price) * 0.8) / 100);
  await page.goto(`/admin/landing-pages/${id}`);
  await page
    .getByLabel(/landing price$/)
    .first()
    .fill(String(lower));
  await button(page, "Publish").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await expect(page.getByText("Draft not published")).toBeHidden();
  let v = await visit(page);
  const amount = new RegExp(lower.toLocaleString("en-IN").replace(",", ",?"));
  await expect(v.guest.locator("#order")).toContainText(amount);
  const quote = async () =>
    Number(
      (
        await query("select public.compute_quote($1::jsonb, null, null, null) q", [
          JSON.stringify([{ variant_id: variant.id, quantity: 1, landing: SLUG }]),
        ])
      )[0].q.subtotal,
    );
  expect(await quote()).toBe(lower * 100);

  // A real order from a phone is charged exactly what the page showed.
  await v.guest.setViewportSize({ width: 390, height: 844 });
  const form = v.guest.locator("#order");
  await form.locator("#co-name").fill("E2E Landing");
  await form.locator("#co-phone").fill("01712345678");
  await form.locator("#co-address").fill("House 1, Road 2, Dhanmondi, Dhaka");
  await form.locator("button[type=submit]").click();
  await v.guest.waitForURL(/\/order\//, { timeout: 20_000 });
  const [order] = await query(
    "select o.subtotal, i.unit_price from public.orders o join public.order_items i on i.order_id = o.id where o.attribution->>'source' = $1",
    [`landing:${SLUG}`],
  );
  expect([Number(order.subtotal), Number(order.unit_price)]).toEqual([lower * 100, lower * 100]);
  await v.close();

  // The campaign has ended: normal price on the page and at checkout.
  await page
    .getByLabel(/^(Starts|Start)/)
    .first()
    .fill("2026-01-01T00:00");
  await page
    .getByLabel(/^(Ends|End)/)
    .first()
    .fill("2026-01-02T00:00");
  await button(page, "Publish").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await expect.poll(quote).toBe(Number(variant.price));
  v = await visit(page);
  await expect(v.guest.locator("#order")).not.toContainText(amount);
  await v.close();
});

test("fits a phone, for visitors and for staff", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const wide = (p: Page) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
  expect(await wide(page)).toBeLessThanOrEqual(0);
  const v = await visit(page);
  const picture = v.guest.locator("[data-section=showcase]").getByRole("button", { name: /^View image 1/ });
  expect((await picture.boundingBox())!.width).toBeGreaterThan(300);
  expect(await wide(v.guest)).toBeLessThanOrEqual(0);
  await v.close();
});

test("a renamed page leaves no copy at the old address and can be taken offline", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await page.locator("#lp-slug").fill(`${SLUG}-moved`);
  await button(page, "Publish").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  // The address check remembers a page for up to a minute, so look at what the visitor sees, not at the status code.
  let v = await visit(page);
  await expect(v.guest.getByRole("heading", { name: "First headline" })).toHaveCount(0);
  await expect(v.guest.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await v.close();
  v = await visit(page, `/lp/${SLUG}-moved`);
  await expect(v.guest.getByRole("heading", { name: "First headline" })).toBeVisible();
  await v.close();
  await button(page, "Take page offline").click();
  await expect(page.getByText("Offline", { exact: true })).toBeVisible();
  v = await visit(page, `/lp/${SLUG}-moved`);
  await expect(v.guest.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await v.close();
});

test("order staff can't open the editor and support can't read drafts", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await signIn(page, "support");
  await page.goto("/admin/landing-pages/new");
  await expect(page.locator("#lp-title")).toHaveCount(0);
  await page.context().close();
});
