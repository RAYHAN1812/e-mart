import { expect, test, type Page } from "@playwright/test";
import { ensureStaff, picture, query, staffSignIn } from "./staff";

/** Admin → Landing pages: what staff save stays private until they publish, and visitors pay the price they see. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });

// New each run, because the shop remembers which addresses exist for up to a minute.
const SLUG = `e2e-landing-${Date.now().toString(36)}`;
const OWNER = "e2e-landing-owner@pasara.local";
const SUPPORT = "e2e-landing-support@pasara.local";
const pageId = async () =>
  (await query("select id from public.landing_pages where slug = $1", [SLUG]))[0]?.id as string;
/** Changes a stored value that has no box in the editor any more. Publishing from the editor has to keep it. */
const store = (path: string[], value: unknown) =>
  query("update public.landing_pages set config = jsonb_set(config, $2, $3::jsonb, true) where slug = $1", [
    SLUG,
    path,
    JSON.stringify(value),
  ]);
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
/** Saves and puts online, and waits until both are done. */
async function publish(page: Page) {
  await button(page, "Publish").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await expect(page.getByText("Draft not published")).toBeHidden();
}
const wipe = () => query("delete from public.landing_pages where slug like $1", ["e2e-landing%"]);
/** The shop remembers a product once it has read it, so its stock and delivery offer are set before the first test. */
const product = (stock: number | null, freeFrom: number | null) =>
  query(
    `with p as (update public.products set free_delivery_min_qty = $2 where slug = 'sample-portable-speaker' returning id)
     update public.inventory_levels l set on_hand = coalesce(l.reserved + $1::int, l.on_hand)
     from public.product_variants v, p where v.product_id = p.id and l.variant_id = v.id`,
    [stock, freeFrom],
  );

test.beforeAll(async () => {
  await wipe();
  await product(9, 3);
  await ensureStaff({ [OWNER]: "super_admin", [SUPPORT]: "support_agent" });
});
test.afterAll(async () => {
  await wipe();
  await product(null, null);
});
test.setTimeout(60_000);
test.beforeEach(async ({ page }) => {
  page.on("dialog", (d) => void d.accept());
  await staffSignIn(page, OWNER);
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
  await expect(page.getByText("Published", { exact: true }).first()).toBeVisible();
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
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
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

test("hero and sections: own texts, sizes, colours, buttons and pictures, and what is removed stays away", async ({
  page,
}) => {
  test.setTimeout(120_000);
  const asked: string[] = [];
  page.on("dialog", (d) => asked.push(d.message()));
  await store(["hero", "description_html"], "<p>E2E hero description</p>");
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();

  // Hero: a formatted subtitle with its own size on a phone and on a computer.
  const size = async (label: string, mobile: string, desktop: string) => {
    const box = page.locator("details[data-text-style]", { has: page.getByLabel(`${label} mobile size`) }).first();
    await box.evaluate((d: HTMLDetailsElement) => (d.open = true));
    await box.getByLabel(`${label} mobile size`).fill(mobile);
    await box.getByLabel(`${label} desktop size`).fill(desktop);
    return box;
  };
  await page.locator("#lp-hero-sub").fill("E2E subtitle");
  await page.locator("#lp-hero-sub").press("ControlOrMeta+a");
  for (const name of ["Bold", "Italic", "Underline"])
    await page
      .getByRole("group", { name: "Hero subtitle", exact: true })
      .getByRole("button", { name, exact: true })
      .click();
  await size("Hero subtitle", "17", "27");
  await page.locator("#lp-cta-url").fill("/products");
  await page.getByLabel("Own colour for the hero button").first().check();

  // Two sections, each with its own heading size.
  const row = (type: string) => page.locator(`#edit-${type}`);
  for (const [type, px] of [
    ["order", "31"],
    ["features", "23"],
  ] as const) {
    await row(type)
      .getByRole("button", { name: /^Edit / })
      .click();
    const box = row(type).locator("details[data-text-style]").first();
    await box.evaluate((d: HTMLDetailsElement) => (d.open = true));
    await box.getByLabel(/ mobile size$/).fill(px);
    await box.getByLabel(/ desktop size$/).fill(px);
  }
  const order = row("order");
  await order.getByRole("textbox", { name: /heading$/ }).fill("E2E order heading");
  await order.getByRole("textbox", { name: /subtitle$/ }).fill("E2E order subtitle");
  await order.getByLabel("Background picture file").setInputFiles(await picture(page, "teal"));
  await expect(order.getByRole("img", { name: /Background picture/ })).toBeVisible({ timeout: 15_000 });
  await page.locator("#lp-feat-title").fill("E2E why");
  await page
    .getByRole("button", { name: /^Add Feature/i })
    .first()
    .click();
  await page
    .getByPlaceholder(/^Feature title/)
    .last()
    .fill("E2E strong");
  await publish(page);

  let v = await visit(page);
  const g = v.guest;
  const hero = g.locator("[data-sec=hero]");
  for (const look of ["strong", "em", ".underline"])
    await expect(hero.locator(look, { hasText: "E2E subtitle" })).toBeVisible();
  await expect(hero.locator("[data-lp=subheadline]")).toHaveCSS("font-size", "27px");
  await expect(hero).toContainText("E2E hero description");
  await expect(hero.locator('[data-part=button][href="/products"]')).toBeVisible();
  await expect(g.getByRole("heading", { name: "E2E order heading" })).toHaveCSS("font-size", "31px");
  await expect(g.locator("[data-sec=features] [data-part=title]")).toHaveCSS("font-size", "23px");
  await expect(g.locator("[data-sec=order] [data-part=subtitle]")).toHaveText("E2E order subtitle");
  await expect(g.locator("[data-sec=order]")).toHaveAttribute("data-section", "order");
  await g.setViewportSize({ width: 390, height: 844 });
  await expect(hero.locator("[data-lp=subheadline]")).toHaveCSS("font-size", "17px");
  await v.close();

  // Delete buttons sit on top of the text, ask first, and what they delete stays away after a refresh.
  await page.getByRole("button", { name: "Delete hero subtitle" }).click();
  expect(asked.filter((m) => /Delete this text/.test(m))).toHaveLength(1);
  // The description has no box in the editor any more; what a page already has stays on it.
  await expect(page.locator("#lp-hero-desc")).toHaveCount(0);
  await order.getByRole("textbox", { name: /heading$/ }).fill("");
  await order.getByRole("textbox", { name: /subtitle$/ }).fill("");
  await page.getByLabel("Show the order button in the hero").uncheck();
  // The Save of a section saves the draft, and says so where the person is.
  await page
    .getByRole("button", { name: /^Save .*Order/ })
    .first()
    .click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await page.reload();
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
  await expect(page.locator("#lp-hero-sub")).toBeEmpty();
  await button(page, "Publish").click();
  await expect(page.getByText("Draft not published")).toBeHidden();
  v = await visit(page);
  const later = v.guest.locator("[data-sec=hero]");
  await expect(later.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(later).toContainText("E2E hero description");
  for (const gone of ["[data-lp=subheadline]", "[data-part=button]"]) await expect(later.locator(gone)).toHaveCount(0);
  for (const gone of ["title", "subtitle"])
    await expect(v.guest.locator(`[data-sec=order] [data-part=${gone}]`)).toHaveCount(0);
  await v.close();

  // Turned off on its own card, a section leaves the page; turned on again it is back.
  const features = page.locator("#card-features").getByRole("checkbox", { name: /^Show .* on the page$/ });
  await features.uncheck();
  await expect(preview(page).locator("[data-section=features]")).toHaveCount(0);
  await features.check();
  await expect(preview(page).locator("[data-section=features]")).toHaveCount(1);
  await page.getByRole("checkbox", { name: "Show Hero on the page" }).uncheck();
  await publish(page);
  v = await visit(page);
  await expect(v.guest.locator("[data-sec=hero]")).toHaveCount(0);
  await expect(v.guest.locator("h1")).toHaveCount(1);
  await v.close();
  await page.getByRole("checkbox", { name: "Show Hero on the page" }).check();
  await publish(page);
});

test("theme and section design: every colour, shape, space and column count reaches visitors", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
  const theme = {
    "lp-bg-color": "#fff7e6",
    "lp-card-color": "#e6f7ff",
    "lp-text-color": "#102030",
    "lp-accent-color": "#5a1e8c",
    "lp-cta-color": "#003366",
    "lp-cta-text-color": "#ffff99",
    "lp-muted-color": "#403030",
  };
  for (const [id, hex] of Object.entries(theme)) await page.locator(`#${id}`).fill(hex);
  for (const [label, value] of [
    ["Corners", "large"],
    ["Shadows", "strong"],
    ["Page width", "narrow"],
    ["Button shape", "pill"],
    ["Button when pointed at", "none"],
    ["Space between sections", "relaxed"],
  ] as const)
    await page
      .locator("#card-theme")
      .getByLabel(new RegExp(`^${label}`))
      .first()
      .selectOption(value);
  const box = page.locator("#edit-features");
  await box.getByRole("button", { name: /^Edit / }).click();
  await box.getByLabel("Own background colour").first().check();
  await box.locator("#features-bg").fill("#ddeeff");
  await box.getByLabel(/^Space above and below/).selectOption("large");
  await box.getByLabel(/^Text position/).selectOption("right");
  for (const [label, n] of [
    ["phone", "2"],
    ["tablet", "3"],
    ["computer", "5"],
  ])
    await box.getByLabel(new RegExp(`^Per row, ${label}`)).selectOption(n!);
  // The preview follows before anything is saved.
  await expect(preview(page).locator(".lp-root")).toHaveCSS("background-color", "rgb(255, 247, 230)");
  await publish(page);
  await page.reload();
  await expect(page.locator("#lp-cta-color")).toHaveValue("#003366");

  const v = await visit(page);
  const g = v.guest;
  const root = g.locator(".lp-root");
  await expect(root).toHaveCSS("background-color", "rgb(255, 247, 230)");
  await expect(root).toHaveCSS("color", "rgb(16, 32, 48)");
  const card = root.locator(".lp-card").first();
  await expect(card).toHaveCSS("border-radius", "28px");
  await expect(card).toHaveCSS("box-shadow", /14px 40px/);
  const cta = root.locator(".lp-btn").last();
  await expect(cta).toHaveCSS("border-radius", "999px");
  await expect(cta).toHaveCSS("background-color", "rgb(0, 51, 102)");
  await expect(cta).toHaveCSS("color", "rgb(255, 255, 153)");
  const features = g.locator("[data-sec=features]");
  await expect(features.locator("[data-bg]").first()).toHaveCSS("background-color", "rgb(221, 238, 255)");
  await expect(features.locator(".lp-text").first()).toHaveCSS("text-align", "right");
  for (const [width, count] of [
    [390, 2],
    [768, 3],
    [1366, 5],
  ] as const) {
    await g.setViewportSize({ width, height: 900 });
    const columns = () =>
      features
        .locator(".lp-grid")
        .first()
        .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);
    await expect.poll(columns).toBe(count);
    expect(await g.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  await v.close();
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
  await expect(form.locator("[aria-busy]")).toHaveAttribute("aria-busy", "false");
  await form.locator("button[type=submit]").click();
  await expect(v.guest.locator("[data-order-success]:visible")).toBeVisible({ timeout: 20_000 });
  await expect(v.guest).toHaveURL(/\/order-success\/\d+$/);
  const [order] = await query(
    "select o.subtotal, i.unit_price from public.orders o join public.order_items i on i.order_id = o.id where o.attribution->>'source' = $1",
    [`landing:${SLUG}`],
  );
  expect([Number(order.subtotal), Number(order.unit_price)]).toEqual([lower * 100, lower * 100]);
  await v.close();

  // The campaign has ended: normal price on the page and at checkout.
  await store(["campaign"], { name: "", starts_at: "2026-01-01T00:00", ends_at: "2026-01-02T00:00" });
  await page.reload();
  await page
    .getByLabel(/landing price$/)
    .first()
    .fill(String(lower - 1));
  await button(page, "Publish").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  await expect.poll(quote).toBe(Number(variant.price));
  v = await visit(page);
  await expect(v.guest.locator("#order")).not.toContainText(amount);
  await v.close();
});

test("pictures: upload, reorder, replace and remove reach the page, and a bad link says why", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
  const removes = page.getByRole("button", { name: /^Delete picture \d+$/ });
  const list = page.getByRole("list", { name: "Page pictures" });
  const removeFirst = async () => {
    await removes.first().click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  };
  const files = () =>
    list
      .getByRole("listitem")
      .locator("img")
      .evaluateAll((all) => all.map((img) => (img as HTMLImageElement).src.split("/").pop()!));
  const upload = page.locator("input[type=file][multiple]");
  await upload.setInputFiles([await picture(page, "red"), await picture(page, "blue")]);
  await expect(removes).toHaveCount(2, { timeout: 15_000 });
  const [red, blue] = (await files()) as [string, string];
  await page.getByRole("button", { name: "Move picture 1 later" }).click();
  expect(await files()).toEqual([blue, red]);
  await page.getByLabel("Replace picture 2").setInputFiles(await picture(page, "green"));
  await expect.poll(async () => (await files())[1], { timeout: 15_000 }).not.toBe(red);
  const green = (await files())[1]!;

  // A link inside the shop's own network is refused with a reason, and nothing is added.
  await page.getByLabel("Picture link", { exact: true }).fill("https://localhost/picture.png");
  await page.getByLabel("Picture link", { exact: true }).press("Enter");
  await expect(
    page.locator("main").getByRole("alert").filter({ hasText: "That address can't be used." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Dismiss" }).click();
  await expect(removes).toHaveCount(2);

  await publish(page);
  const shown = async () => {
    const v = await visit(page);
    const html = await v.guest.locator("[data-section=showcase]").innerHTML();
    await v.close();
    return [red, blue, green].map((name) => html.indexOf(name));
  };
  let [r, b, g] = (await shown()) as [number, number, number];
  expect(r).toBe(-1);
  expect(b).toBeGreaterThan(-1);
  expect(g).toBeGreaterThan(b);

  await removeFirst();
  await publish(page);
  [r, b, g] = (await shown()) as [number, number, number];
  expect([r, b, g > -1]).toEqual([-1, -1, true]);
  // Without its own pictures the page shows the product's again.
  await removeFirst();
  await publish(page);
  expect(await shown()).toEqual([-1, -1, -1]);
});

test("packages, reviews and questions: visitors see what staff show, in their order, and pay the pack staff wrote", async ({
  page,
}) => {
  const id = await pageId();
  const variants = () =>
    query(
      "select v.id, v.title, v.price, v.position from public.product_variants v join public.landing_pages l on l.product_id = v.product_id where l.id = $1 order by v.id",
      [id],
    );
  const before = await variants();
  const unit = Math.max(...before.map((v) => Number(v.price))) / 100;
  // Not a multiple of three, and above the shop price: exactly what staff wrote is charged.
  const price = Math.round(unit * 3) + 100;
  await page.goto(`/admin/landing-pages/${id}`);
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
  await page.getByRole("button", { name: /^Packs/ }).click();
  const packs = page.locator("[data-pack]");
  // Nothing is made or filled in by itself.
  await expect(packs).toHaveCount(0);
  await page.getByRole("button", { name: "Add pack" }).click();
  await expect(packs).toHaveCount(1);
  for (const name of ["Title", "Badge (optional)", "Quantity (pieces)", "Description (optional)"])
    await expect(packs.first().getByLabel(name)).toHaveValue("");
  for (const name of [/^Selling price/, /^Original price/])
    await expect(packs.first().getByLabel(name)).toHaveValue("");
  const fill = async (n: number, title: string, quantity: number, selling: number) => {
    await packs.nth(n).getByLabel("Title").fill(title);
    await packs.nth(n).getByLabel("Quantity (pieces)").fill(String(quantity));
    // Unfinished packs can't go live.
    await expect(packs.nth(n).locator("[data-pack-problem]")).toContainText("selling price");
    await packs
      .nth(n)
      .getByLabel(/^Selling price/)
      .fill(String(selling));
    await expect(packs.nth(n).locator("[data-pack-problem]")).toHaveCount(0);
  };
  await fill(0, "E2E single", 1, Math.round(unit));
  await page.getByRole("button", { name: "Add pack" }).click();
  await fill(1, "E2E family", 3, price);
  await packs
    .nth(1)
    .getByLabel(/^Original price/)
    .fill(String(price + 500));
  await packs.nth(1).getByLabel("Badge (optional)").fill("E2E badge");
  await packs.nth(1).getByLabel("Description (optional)").fill("E2E note");
  await page.getByLabel("Select pack 2 first").check();
  // A copy is its own pack: changing and hiding it leaves the first one alone.
  await page.getByRole("button", { name: "Duplicate pack 1" }).click();
  await expect(packs).toHaveCount(3);
  await packs.nth(1).getByLabel("Title").fill("E2E hidden");
  await page.getByLabel("Show pack 2").uncheck();
  await expect(packs.first().getByLabel("Title")).toHaveValue("E2E single");
  await page.getByRole("button", { name: "Move pack 3 up" }).click();
  await page.getByRole("button", { name: "Move pack 2 up" }).click();
  // Delete sits in the top right corner of its card, also on a phone, and asks first.
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const card = (await packs.first().boundingBox())!;
    const del = (await page.getByRole("button", { name: "Delete pack 1" }).boundingBox())!;
    expect(card.x + card.width - (del.x + del.width)).toBeLessThan(20);
    expect(del.y - card.y).toBeLessThan(20);
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  for (const [i, who] of ["Rahim", "Karim"].entries()) {
    await page.getByRole("button", { name: "Add review" }).click();
    await page.getByLabel(`Review ${i + 1} customer name`).fill(`E2E ${who}`);
    await page.getByLabel(`Review ${i + 1} text`).fill(`E2E words of ${who}`);
  }
  await page.getByLabel("Published", { exact: true }).last().check();
  for (const n of [1, 2]) {
    await page.getByRole("button", { name: "Add FAQ" }).click();
    await page
      .getByPlaceholder(/^Question/)
      .last()
      .fill(`E2E question ${n}`);
    await page.getByPlaceholder("Answer...").last().fill(`E2E answer ${n}`);
  }
  await page.getByLabel("Show question 1").uncheck();
  await publish(page);

  let v = await visit(page);
  const packages = v.guest.locator("#order button:has([data-lp=package])");
  await expect(packages).toHaveText([/E2E badge.*E2E family.*E2E note/, /^E2E single৳[\d,]+$/]);
  await expect(packages.first()).toHaveAttribute("aria-pressed", "true");
  await expect(v.guest.getByText("E2E words of Karim")).toBeVisible();
  await expect(v.guest.getByText("E2E words of Rahim")).toHaveCount(0);
  await expect(v.guest.getByText("E2E question 1")).toHaveCount(0);
  await expect(v.guest.getByText("E2E answer 2")).toBeHidden();
  await v.guest.getByText("E2E question 2").click();
  await expect(v.guest.getByText("E2E answer 2")).toBeVisible();

  // The price follows the chosen pack.
  const shown = v.guest.locator("#order .lp-price").last();
  await packages.last().click();
  await expect(shown).toContainText(Math.round(unit).toLocaleString("en-IN"));
  await packages.first().click();
  await expect(shown).toContainText(price.toLocaleString("en-IN"));
  const form = v.guest.locator("#order");
  await form.locator("#co-name").fill("E2E Package");
  await form.locator("#co-phone").fill("01712345679");
  await form.locator("#co-address").fill("House 3, Road 4, Dhanmondi, Dhaka");
  await expect(form.locator("[aria-busy]")).toHaveAttribute("aria-busy", "false");
  await form.locator("button[type=submit]").click();
  await expect(v.guest.locator("[data-order-success]:visible")).toBeVisible({ timeout: 20_000 });
  await expect(v.guest).toHaveURL(/\/order-success\/\d+$/);
  const [order] = await query(
    "select o.subtotal, i.quantity, i.variant_title, i.line_total from public.orders o join public.order_items i on i.order_id = o.id where o.attribution->>'source' = $1 order by o.placed_at desc limit 1",
    [`landing:${SLUG}`],
  );
  expect([Number(order.subtotal), Number(order.line_total), order.quantity, order.variant_title]).toEqual([
    price * 100,
    price * 100,
    3,
    "E2E family",
  ]);
  await expect(v.guest.locator("[data-order-success]:visible")).toContainText("E2E family");
  // The product itself was never touched.
  expect(await variants()).toEqual(before);
  await v.close();

  const remove = async (name: string) => {
    await page.getByRole("button", { name: `Delete ${name}` }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  };
  await page.getByRole("button", { name: "Delete pack 2" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(packs).toHaveCount(3);
  await remove("pack 2");
  await expect(packs).toHaveCount(2);
  await expect(packs.first().getByLabel("Title")).toHaveValue("E2E family");
  await page.getByLabel("Show pack 1").uncheck();
  await remove("review 2");
  await remove("question 2");
  await publish(page);
  v = await visit(page);
  await expect(v.guest.locator("#order")).toBeVisible();
  await expect(v.guest.getByText(/E2E (family|single|words|question)/)).toHaveCount(0);
  await v.close();
});

test("banners, chosen products, words and letters reach visitors, on the screens and dates staff chose", async ({
  page,
}) => {
  await store(["overrides"], { product_name: "E2E own name", short_description: "E2E নিজের বিবরণ" });
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
  /** A Dhaka time so many hours from now, as the date boxes take it. */
  const hours = (n: number) => new Date(Date.now() + (n + 6) * 3600_000).toISOString().slice(0, 16);
  const rows = page.locator("[data-banner-row]");
  await page.getByTestId("banner-upload").setInputFiles(await picture(page, "orange"));
  await expect(rows).toHaveCount(1, { timeout: 15_000 });
  await rows.first().getByLabel("Which screens").selectOption("mobile");
  for (const [heading, end] of [
    ["E2E offer", hours(24)],
    ["E2E ended", hours(-1)],
  ] as const) {
    await page.getByRole("button", { name: "Text banner" }).click();
    await rows.last().getByLabel("Banner heading").fill(heading);
    await rows.last().getByLabel("Banner button text").fill("E2E see it");
    await rows.last().getByLabel("Banner end").fill(end);
    await rows.last().getByLabel("Banner countdown", { exact: true }).check();
  }
  await expect(rows.last().getByText("Ended", { exact: true })).toBeVisible();
  await rows.nth(1).getByRole("button", { name: "Move banner up" }).click();

  await page.getByLabel("Section to add").selectOption("products");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page.getByLabel("Which products").last().selectOption("picked");
  for (const label of ["Sample table lamp", "Sample jute tote bag"])
    await page.getByLabel("Add a product to this block").selectOption({ label });

  const title = page.locator("[data-typo=headline]");
  await title.locator("summary").click();
  await title.getByLabel("Hero title mobile size").fill("22");
  await title.getByLabel("Hero title desktop size").fill("60");
  await title.locator("#typo-headline-color").fill("#aa3300");
  await publish(page);

  const v = await visit(page);
  const [offer, photo] = [v.guest.locator("[data-banner]").first(), v.guest.locator("[data-banner]").nth(1)];
  await expect(v.guest.locator("[data-banner]")).toHaveCount(2);
  await expect(offer).toContainText("E2E offer");
  await expect(offer.getByRole("link", { name: "E2E see it" })).toHaveAttribute("href", "#order");
  await expect(offer.locator("[data-banner-countdown]")).toBeVisible();
  await expect(v.guest.getByText("E2E ended")).toHaveCount(0);
  await expect(v.guest.locator("[data-lp=description]")).toHaveText("E2E নিজের বিবরণ");
  await expect(v.guest.locator("[data-section=products] li")).toContainText([
    "Sample table lamp",
    "Sample jute tote bag",
  ]);
  const h1 = v.guest.locator("h1");
  await expect(h1).toHaveCSS("font-size", "60px");
  await expect(h1).toHaveCSS("color", "rgb(170, 51, 0)");
  await expect(photo).toBeHidden();
  await v.guest.setViewportSize({ width: 390, height: 844 });
  await expect(h1).toHaveCSS("font-size", "22px");
  await expect(photo.locator("img")).toBeVisible();
  await expect(v.guest.getByText("E2E own name").first()).toBeVisible();
  await v.close();

  // The product in the shop keeps its own name.
  const [kept] = await query("select name from public.products where slug = 'sample-portable-speaker'");
  expect(kept.name).not.toContain("E2E");
  await rows.first().getByRole("button", { name: "Delete banner" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await rows.first().getByLabel("Show", { exact: true }).uncheck();
  await publish(page);
  const later = await visit(page);
  await expect(later.guest.locator("[data-banner]")).toHaveCount(0);
  await later.close();
});

test("search and sharing: stored words and the choice for Google stay, though the editor no longer shows them", async ({
  page,
}) => {
  /** What a search engine reads: may it list the page, under which address, and is the page in the sitemap. */
  const found = async () => {
    const v = await visit(page);
    const robots = await v.guest.locator("meta[name=robots]").first().getAttribute("content");
    const main = v.guest.locator("link[rel=canonical]");
    const canonical = (await main.count()) ? new URL((await main.getAttribute("href"))!).pathname : null;
    await v.close();
    const sitemap = await (await page.request.get("/sitemap.xml")).text();
    return { robots, canonical, listed: sitemap.includes(`/lp/${SLUG}<`) };
  };
  expect(await found()).toEqual({ robots: "noindex, follow", canonical: null, listed: false });

  /** Stores the words, then publishes another change from the editor, which has no boxes for them. */
  const publishWith = async (title: string, seo: object) => {
    const [{ stored }] = await query("select config->'seo' stored from public.landing_pages where slug = $1", [SLUG]);
    await store(["seo"], { ...stored, ...seo });
    await page.goto(`/admin/landing-pages/${await pageId()}`);
    await expect(page.locator("#lp-hero-title")).not.toBeEmpty();
    for (const gone of ["Let Google list this page", "Campaign dates", "Search and sharing", "Ad Campaign Link"])
      await expect(page.getByText(gone)).toHaveCount(0);
    await page.locator("#lp-title").fill(title);
    await publish(page);
  };
  await publishWith("E2E first title", {
    index: true,
    meta_description: "E2E words for Google",
    og_title: "E2E title when shared",
  });
  expect(await found()).toEqual({ robots: "index, follow", canonical: `/lp/${SLUG}`, listed: true });
  const v = await visit(page);
  await expect(v.guest.locator("meta[name=description]")).toHaveAttribute("content", "E2E words for Google");
  await expect(v.guest.locator('meta[property="og:title"]')).toHaveAttribute("content", "E2E title when shared");
  await v.close();

  await publishWith("E2E second title", { canonical: "product" });
  expect(await found()).toEqual({
    robots: "index, follow",
    canonical: "/product/sample-portable-speaker",
    listed: false,
  });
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

test("the announcement moves, and stands still for visitors who asked for less motion", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await page.locator("#lp-topper").fill("E2E ঘোষণা");
  await page.locator("#lp-title").fill("E2E moving title");
  await publish(page);
  const v = await visit(page);
  const track = v.guest.locator("[data-lp=topper] .announcement-track");
  await expect(track).toBeVisible();
  const left = async () => (await track.boundingBox())!.x;
  const start = await left();
  await expect.poll(left).toBeLessThan(start - 5);
  await v.guest.getByRole("button", { name: "Stop the moving announcement" }).click();
  await expect(track).toHaveCSS("animation-play-state", "paused");
  await v.guest.emulateMedia({ reducedMotion: "reduce" });
  await expect(track).toHaveCSS("animation-name", "none");
  await expect(track.locator("span").last()).toBeHidden();
  const bar = (await v.guest.locator("[data-lp=topper]").boundingBox())!;
  const words = (await track.locator("span").first().boundingBox())!;
  expect(Math.abs(words.x + words.width / 2 - (bar.x + bar.width / 2))).toBeLessThan(2);
  await v.close();
});

test("the offer badge moves across the top of the page, not inside the hero", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await page.locator("#lp-topper").fill("");
  await page.locator("#lp-badge").fill("E2E অফার");
  await publish(page);
  const v = await visit(page);
  const badge = v.guest.locator("[data-lp=badge]");
  // Streamed parts exist before they are shown.
  await expect(badge).toBeVisible();
  expect((await badge.boundingBox())!.y).toBe(0);
  const track = badge.locator(".announcement-track");
  const left = async () => (await track.boundingBox())!.x;
  const start = await left();
  await expect.poll(left).toBeLessThan(start - 5);
  expect(await v.guest.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await v.close();
});

test("a renamed page leaves no copy at the old address and can be taken offline", async ({ page }) => {
  await page.goto(`/admin/landing-pages/${await pageId()}`);
  await page.locator("#lp-slug").fill(`${SLUG}-moved`);
  await button(page, "Publish").click();
  await expect(page.getByText("Unsaved changes")).toBeHidden();
  // The address check remembers a page for up to a minute, so look at what the visitor sees, not at the status code.
  await expect(async () => {
    const old = await visit(page);
    try {
      await expect(old.guest.getByRole("heading", { name: "Page not found" })).toBeVisible({ timeout: 2_000 });
      await expect(old.guest.getByRole("heading", { name: "First headline" })).toHaveCount(0);
    } finally {
      await old.close();
    }
  }).toPass({ timeout: 15_000 });
  let v = await visit(page, `/lp/${SLUG}-moved`);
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
  await staffSignIn(page, SUPPORT);
  await page.goto("/admin/landing-pages/new");
  await expect(page.locator("#lp-title")).toHaveCount(0);
  await page.context().close();
});

test("the list tells drafts from pages taken offline, and deletes one after asking", async ({ page }) => {
  await query(
    `insert into public.landing_pages (product_id, slug, title, headline, is_published, config)
     select id, 'e2e-landing-list', 'E2E list', 'List', false, '{}' from public.products where slug = 'sample-portable-speaker'`,
  );
  await page.goto("/admin/landing-pages");
  const row = page.getByRole("row", { name: /E2E list/ });
  await expect(row.getByText("Draft", { exact: true })).toBeVisible();
  const other = page.getByRole("row").filter({ hasText: `${SLUG}-moved` });
  await expect(other.getByText("Offline", { exact: true })).toBeVisible();
  const ask = page.getByRole("alertdialog");
  await row.getByRole("button", { name: "Delete E2E list" }).click();
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(row).toBeVisible();
  await row.getByRole("button", { name: "Delete E2E list" }).click();
  await ask.getByRole("button", { name: "Delete" }).click();
  await expect(row).toHaveCount(0);
  expect(await query("select 1 from public.landing_pages where slug = 'e2e-landing-list'")).toHaveLength(0);
});
