import { expect, test, type Locator, type Page } from "@playwright/test";
import { defaultUiSettings } from "../src/lib/ui-settings/schema";
import { ensureStaff, newPhone, placeTestOrder, query, staffSignIn } from "./staff";

/** Admin → Settings, one test per section: change, save, reload, and check that the shop really behaves differently. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });

const staff = {
  owner: "e2e-settings-owner@pasara.local",
  admin: "e2e-settings-admin@pasara.local",
  support: "e2e-settings-support@pasara.local",
};
const signIn = (page: Page, who: keyof typeof staff = "owner") => staffSignIn(page, staff[who]);
const open = (page: Page, tab: string) => page.goto(`/admin/settings?tab=${tab}`);
const formWith = (page: Page, name: string) => page.locator("form", { has: page.locator(`[name="${name}"]`) });
const setting = async (key: string) =>
  (await query("select value from public.settings where key = $1", [key]))[0]?.value;

let before: { key: string; value: unknown; is_public: boolean }[] = [];
let zones: { id: string; base_fee: string; name: string; is_active: boolean }[] = [];
test.beforeAll(async () => {
  await ensureStaff({
    [staff.owner]: "super_admin",
    [staff.admin]: "administrator",
    [staff.support]: "support_agent",
  });
  before = await query("select key, value, is_public from public.settings");
  zones = await query("select id, base_fee, name, is_active from public.delivery_zones");
});
test.afterAll(async ({ browser }) => {
  if (!before.length) return;
  await query("delete from public.settings where not (key = any($1))", [before.map((r) => r.key)]);
  for (const r of before)
    await query("update public.settings set value = $2::jsonb where key = $1 and value is distinct from $2::jsonb", [
      r.key,
      JSON.stringify(r.value),
    ]);
  for (const z of zones)
    await query(
      "update public.delivery_zones set base_fee = $2, name = $3, is_active = $4 where id = $1 and (base_fee, name, is_active) is distinct from ($2, $3, $4)",
      [z.id, z.base_fee, z.name, z.is_active],
    );
  // The shop keeps copies of these settings; refresh them so later tests see the restored ones.
  const page = await (await browser.newContext()).newPage();
  await signIn(page);
  await open(page, "performance");
  await page.getByRole("button", { name: "Refresh the storefront now" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await page.context().close();
});
test("general: details and logo pictures save, survive a reload and show in the shop", async ({ page }) => {
  await signIn(page);
  await open(page, "general");
  const form = formWith(page, "legalName");
  const save = form.getByRole("button", { name: "Save store details" });
  // Right after a new build the first page can take a moment before it reacts to typing.
  await expect(async () => {
    await form.locator('[name="phone"]').fill("");
    await form.locator('[name="phone"]').fill("+8801700000001");
    await expect(form.getByText("You have unsaved changes.")).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 15_000 });
  await form.getByRole("button", { name: "Undo changes" }).click();
  await expect(form.locator('[name="phone"]')).not.toHaveValue("+8801700000001");
  await expect(form.getByText("You have unsaved changes.")).toHaveCount(0);

  await form.locator('[name="phone"]').fill("+8801700000001");
  await form.locator('[name="hours"]').fill("Settings test hours");
  await form.getByLabel("Browser tab icon file").setInputFiles("public/icon.png");
  await expect(form.locator('[name="iconUrl"]')).toHaveValue(/site-media\/banners\/.+\.png$/);
  await save.click();
  await expect(form.getByRole("status")).toHaveText("Store details saved.");
  await page.reload();
  await expect(form.locator('[name="phone"]')).toHaveValue("+8801700000001");
  await page.goto("/");
  await expect(page.locator("footer").getByText("Settings test hours")).toBeVisible();
  await expect(page.locator('link[rel="icon"]')).toHaveAttribute("href", /site-media\/banners/);

  // Refused by the server as well, not only by the browser's own check.
  await open(page, "general");
  await form.evaluate((f: HTMLFormElement) => (f.noValidate = true));
  await form.locator('[name="email"]').fill("not-an-email");
  await save.click();
  await expect(form.getByRole("alert")).toContainText("email");
  expect((await setting("brand")).contact.email).not.toBe("not-an-email");
  // The other sections of the same row were not touched.
  expect((await setting("brand")).contact.hours).toBe("Settings test hours");
});

test("a second person's change is not overwritten", async ({ page, browser }) => {
  await signIn(page);
  await open(page, "general");
  const other = await (await browser.newContext()).newPage();
  await signIn(other, "admin");
  await open(other, "general");
  const theirs = formWith(other, "legalName");
  await theirs.locator('[name="tagline"]').fill("Saved by the second person");
  await theirs.getByRole("button", { name: "Save store details" }).click();
  await expect(theirs.getByRole("status")).toBeVisible();

  const mine = formWith(page, "legalName");
  await mine.locator('[name="tagline"]').fill("Saved by the first person");
  await mine.getByRole("button", { name: "Save store details" }).click();
  await expect(mine.getByRole("alert")).toContainText("Someone changed these settings");
  expect((await setting("brand")).tagline).toBe("Saved by the second person");
  await other.context().close();
});

test("leaving with unsaved changes asks first", async ({ page }) => {
  await signIn(page);
  await open(page, "general");
  await formWith(page, "legalName").locator('[name="tagline"]').fill("Not saved");
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  page.once("dialog", (d) => d.dismiss());
  await nav.getByRole("link", { name: "Performance" }).click();
  await expect(page).toHaveURL(/tab=general/);
  await expect(formWith(page, "legalName").locator('[name="tagline"]')).toHaveValue("Not saved");
  page.once("dialog", (d) => d.accept());
  await nav.getByRole("link", { name: "Performance" }).click();
  await expect(page).toHaveURL(/tab=performance/);
});

test("appearance: theme and announcement bar reach the shop without changing each other", async ({ page }) => {
  await signIn(page);
  await open(page, "appearance");
  const theme = formWith(page, "primaryForeground");
  const footer = formWith(page, "footerHiddenCategories");
  await theme.locator('[name="primary"]').fill("#ffff00");
  await theme.getByRole("button", { name: "Save colours" }).click();
  await expect(theme.getByRole("alert")).toContainText("too light");
  await theme.locator('[name="primary"]').fill("#123456");
  await theme.getByRole("button", { name: "Save colours" }).click();
  await expect(theme.getByRole("status")).toHaveText("Colours saved. The website shows them now.");
  await footer.locator('[name="about"]').fill("Settings test footer");
  await footer.getByRole("button", { name: "Save footer" }).click();
  await expect(footer.getByRole("status")).toHaveText("Footer saved. The website shows it now.");

  const look = formWith(page, "ticker_text");
  await look.locator('[name="ticker_text"]').fill("Settings test bar");
  await look.getByRole("button", { name: "Save buttons and top bar" }).click();
  await expect(look.getByRole("status")).toBeVisible();
  expect((await setting("brand")).colors.primary).toBe("#123456");
  await page.goto("/");
  await expect(page.getByText("Settings test bar").first()).toBeAttached();
  await expect(page.getByText("Settings test footer")).toBeVisible();
});

test("appearance: every button and top bar setting is saved and used by the shop", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await query(
    `update public.settings set value = jsonb_set(jsonb_set(value, '{contact}', coalesce(value->'contact','{}') || '{"phone":"01712345678","whatsapp":"01812345678"}'), '{social}', coalesce(value->'social','{}') || '{"messenger":"https://m.me/e2e-shop"}') where key = 'brand'`,
  );
  await open(page, "performance");
  await page.getByRole("button", { name: "Refresh the storefront now" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await open(page, "appearance");
  const look = formWith(page, "ticker_text");
  const save = async () => {
    await look.getByRole("button", { name: "Save buttons and top bar" }).click();
    await expect(look.getByRole("status")).toBeVisible();
  };
  const colours = { order: "#112233", cart: "#223344", whatsapp: "#334455", messenger: "#445566", call: "#556677" };
  for (const [key, bg] of Object.entries(colours)) {
    await look.locator(`[name="${key}_default"]`).uncheck();
    await look.locator(`[name="${key}_bg"]`).fill(bg);
    await look.locator(`[name="${key}_fg"]`).fill("#ffffee");
  }
  // Text nobody could read is refused.
  await look.locator('[name="call_fg"]').fill("#556688");
  await expect(look.getByText(/^Contrast 1\.\d:1 \(too low/)).toBeVisible();
  await look.getByRole("button", { name: "Save buttons and top bar" }).click();
  await expect(look.getByRole("alert")).toContainText("too close");
  await look.locator('[name="call_fg"]').fill("#ffffee");
  await look.locator('[name="callLabel"]').fill("E2E call");
  const labels = {
    orderLabel: "E2E order",
    cartLabel: "E2E cart",
    whatsappLabel: "E2E chat",
    messengerLabel: "E2E msg",
  };
  for (const [key, text] of Object.entries(labels)) await look.locator(`[name="${key}"]`).fill(text);
  await look.locator('[name="ticker_text"]').fill("E2E bar text");
  await look.locator('[name="ticker_default"]').uncheck();
  await look.locator('[name="ticker_bg"]').fill("#101010");
  await look.locator('[name="ticker_color"]').fill("#fafafa");
  await look.locator('[name="ticker_size_desktop"]').fill("21");
  await look.locator('[name="ticker_size_mobile"]').fill("12");
  await look.locator('[name="ticker_align"]').selectOption("right");
  for (const box of ["bold", "scroll", "hotline"]) await look.locator(`[name="ticker_${box}"]`).uncheck();
  await save();
  await page.reload();
  await expect(look.locator('[name="messenger_bg"]')).toHaveValue(colours.messenger);
  await expect(look.locator('[name="whatsappLabel"]')).toHaveValue("E2E chat");
  // "Undo changes" puts the saved values back.
  // Tried again until the reloaded page answers to typing.
  const undo = look.getByRole("button", { name: "Undo changes" });
  await expect(async () => {
    await look.locator('[name="ticker_size_desktop"]').fill("27");
    await look.locator('[name="ticker_size_desktop"]').fill("28");
    await expect(undo).toBeEnabled({ timeout: 500 });
  }).toPass();
  await undo.click();
  await expect(look.locator('[name="ticker_size_desktop"]')).toHaveValue("21");

  const rgb = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
  const shop = await (
    await page
      .context()
      .browser()!
      .newContext({ baseURL: new URL(page.url()).origin })
  ).newPage();
  await shop.goto("/product/sample-table-lamp");
  const main = shop.locator("main");
  const buttons = {
    order: main.getByRole("button", { name: "E2E order", exact: true }).first(),
    cart: main.getByRole("button", { name: "E2E cart", exact: true }).first(),
    whatsapp: main.locator('a[href^="https://wa.me/"].w-full'),
    messenger: main.locator('a[href="https://m.me/e2e-shop"].w-full'),
    call: main.locator('a[href="tel:01712345678"].w-full'),
  };
  for (const [key, button] of Object.entries(buttons)) {
    await expect(button, key).toHaveCSS("background-color", rgb(colours[key as keyof typeof colours]));
    await expect(button, key).toHaveCSS("color", rgb("#ffffee"));
  }
  await expect(buttons.whatsapp).toHaveAttribute("href", /8801812345678/);
  await expect(buttons.whatsapp).toHaveText("E2E chat: 01812345678");
  await expect(buttons.messenger).toHaveText("E2E msg");
  await expect(buttons.call).toHaveText("E2E call");

  const bar = shop.getByRole("complementary", { name: "Announcement" });
  await expect(bar).toHaveText("E2E bar text");
  await expect(bar).toHaveCSS("background-color", rgb("#101010"));
  await expect(bar).toHaveCSS("color", rgb("#fafafa"));
  await expect(bar.locator(".announcement-track")).toHaveCount(0);
  const inside = bar.locator(".ann-text");
  for (const [width, size] of [
    [1366, "21px"],
    [390, "12px"],
  ] as const) {
    await shop.setViewportSize({ width, height: 800 });
    await expect(inside).toHaveCSS("font-size", size);
    await expect(inside).toHaveCSS("font-weight", "400");
    const [outer, words] = [await inside.boundingBox(), await bar.getByText("E2E bar text").boundingBox()];
    expect(outer!.x + outer!.width - (words!.x + words!.width)).toBeLessThan(30);
    expect(await shop.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }

  // Scrolling again, bold, with the hotline; the call button goes with its text; the order button is standard again.
  for (const box of ["bold", "scroll", "hotline"]) await look.locator(`[name="ticker_${box}"]`).check();
  await look.locator('[name="ticker_speed"]').fill("77");
  for (const key of ["callLabel", "whatsappLabel", "messengerLabel"]) await look.locator(`[name="${key}"]`).fill("");
  await look.locator('[name="order_default"]').check();
  await save();
  await shop.reload();
  await expect(bar.locator(".announcement-track")).toHaveCSS("animation-duration", "77s");
  await expect(inside).toHaveCSS("font-weight", "600");
  await expect(bar).toContainText("01712345678");
  for (const key of ["call", "whatsapp", "messenger"] as const) await expect(buttons[key], key).toHaveCount(0);
  // The colour boxes show the colour the shop really uses.
  await expect(buttons.order).toHaveCSS("background-color", rgb(await look.locator('[name="order_bg"]').inputValue()));
  await expect(buttons.cart).toHaveCSS("background-color", rgb(colours.cart));

  // The cart button goes with its text too. The order button always keeps one, and still opens the form.
  await look.locator('[name="cartLabel"]').fill("");
  await save();
  await shop.reload();
  await expect(buttons.cart).toHaveCount(0);
  await buttons.order.click();
  await expect(shop.locator("#co-name")).toBeVisible();
  await look.locator('[name="orderLabel"]').evaluate((e: HTMLInputElement) => (e.required = false));
  await look.locator('[name="orderLabel"]').fill("");
  await look.getByRole("button", { name: "Save buttons and top bar" }).click();
  await expect(look.getByRole("alert")).toContainText("write a text");
  // The later tests press the standard buttons.
  await look.locator('[name="orderLabel"]').fill("অর্ডার করুন");
  await look.locator('[name="cartLabel"]').fill("কার্টে যোগ করুন");
  await save();

  // Without its own text the bar shows the announcements from Content, and nothing when there are none.
  await look.locator('[name="ticker_text"]').fill("");
  await save();
  const strips = await query("select title from public.banners where placement = 'promo_strip' and is_active");
  await shop.reload();
  if (strips.length) await expect(bar).toContainText(strips[0]!.title);
  else await expect(bar).toHaveCount(0);
  await look.locator('[name="ticker_text"]').fill("E2E bar text");
  await look.locator('[name="ticker_hidden"]').check();
  await save();
  await shop.reload();
  await expect(shop.getByRole("contentinfo").first()).toBeVisible();
  await expect(bar).toHaveCount(0);
  await look.locator('[name="ticker_hidden"]').uncheck();
  await look.locator('[name="ticker_text"]').fill("Settings test bar");
  await save();
  await shop.context().close();
});

test("appearance: fonts and website texts reach the shop only when they are saved or published", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await open(page, "appearance");
  const guest = await (await browser.newContext()).newPage();
  const font = async () => {
    await guest.goto("/");
    return guest.evaluate(() => getComputedStyle(document.body).fontFamily);
  };
  const fonts = formWith(page, "bengali");
  await fonts.locator('[name="bengali"]').selectOption("anek-bangla");
  await fonts.locator('[name="english"]').selectOption("poppins");
  await fonts.getByRole("button", { name: "Save fonts" }).click();
  await expect(fonts.getByRole("status")).toBeVisible();
  expect(await setting("site.typography")).toEqual({ bengali: "anek-bangla", english: "poppins" });
  expect(await font()).toMatch(/Poppins.*Anek/i);
  await fonts.getByRole("button", { name: "Reset to original" }).click();
  await expect(fonts.locator('[name="english"]')).toHaveValue("default");
  expect(await font()).not.toMatch(/Poppins|Anek/i);

  const text = page.getByLabel("Notice under the hero");
  const press = (name: string) => page.getByRole("button", { name, exact: true }).click();
  await text.fill("Settings test notice");
  await press("Save draft");
  await expect(page.getByText("Draft saved. Visitors still see the published version.")).toBeVisible();
  await guest.goto("/");
  await expect(guest.getByText("Settings test notice")).toHaveCount(0);
  await page.reload();
  await expect(text).toHaveValue("Settings test notice");
  await press("Publish");
  await expect(page.getByText("Published. The website shows these texts now.")).toBeVisible();
  await guest.goto("/");
  await expect(guest.getByText("Settings test notice")).toBeVisible();

  await text.fill("Only a draft");
  await press("Save draft");
  await expect(page.getByText("Draft saved. Visitors still see the published version.")).toBeVisible();
  await press("Discard changes");
  await expect(page.getByText("Draft discarded.")).toBeVisible();
  await expect(text).toHaveValue("Settings test notice");
  await page.reload();
  await expect(text).toHaveValue("Settings test notice");
  await guest.context().close();
});

test("appearance: the line under the order button is the owner's, on every order form", async ({ page, browser }) => {
  await signIn(page);
  await open(page, "appearance");
  await awake(page);
  const box = page.getByLabel("Line under the order button");
  const publish = async (value: string) => {
    await box.fill(value);
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByText("Published. The website shows these texts now.")).toBeVisible();
  };
  const guest = await (await browser.newContext()).newPage();
  const line = guest.locator("[data-co=terms]");
  const checkout = async () => {
    await guest.goto("/product/sample-steel-water-bottle");
    await guest.getByRole("button", { name: "অর্ডার করুন" }).first().click();
    await expect(guest.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).first()).toBeVisible();
  };
  await checkout();
  await expect(line).toContainText("মেনে নিচ্ছেন");
  await publish("Our rules: {terms}, {privacy}.");
  await checkout();
  await expect(line).toHaveText("Our rules: শর্তাবলী, গোপনীয়তা নীতি.");
  await expect(line.locator("a").nth(1)).toHaveAttribute("href", "/privacy-policy");
  await publish("");
  await checkout();
  await expect(line).toHaveCount(0);
  await guest.context().close();
});

test("a new store with a long name and no pictures fits a phone and has its own tab icon", async ({ browser }) => {
  const brand = (await setting("brand")) as { name: string; logo: Record<string, unknown> };
  const page = await (await browser.newContext({ viewport: { width: 360, height: 800 } })).newPage();
  const owner = await (await browser.newContext()).newPage();
  await signIn(owner);
  const refresh = async (value: unknown) => {
    await query("update public.settings set value = $1::jsonb where key = 'brand'", [JSON.stringify(value)]);
    await open(owner, "performance");
    await owner.getByRole("button", { name: "Refresh the storefront now" }).click();
    await expect(owner.getByRole("status")).toBeVisible();
  };
  await refresh({
    ...brand,
    name: "Kitchen Corner Shop BD",
    logo: { ...brand.logo, wordmarkUrl: null, markUrl: null, iconUrl: null },
  });
  await page.goto("/");
  await expect(page.locator(".site-logo")).toHaveText("Kitchen Corner Shop BD");
  await noSideways(page);
  await expect(page.locator("link[rel=icon]")).toHaveAttribute("href", /^data:image\/svg\+xml/);
  await refresh(brand);
  await page.context().close();
  await owner.context().close();
});

const rgbOf = (hex: string) => `rgb(${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ")})`;
/** The form answers to typing: what is typed before that is lost when the page wakes up. */
const awake = (page: Page) =>
  page.waitForFunction(() => {
    const boxes = [...document.querySelectorAll("form input[name=versions]")];
    return boxes.length > 0 && boxes.every((e) => Object.keys(e).some((k) => k.startsWith("__reactProps")));
  });
const noSideways = (p: Page) =>
  expect.poll(() => p.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("appearance: colours, header and footer reach visitors on every screen size", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signIn(page);
  await open(page, "appearance");
  await awake(page);
  const press = async (form: Locator, name: string) => {
    await form.getByRole("button", { name, exact: true }).click();
    await expect(form.getByRole("status")).toContainText("The website shows");
  };
  const colours = formWith(page, "primaryForeground");
  const header = formWith(page, "logoDesktop");
  const footer = formWith(page, "quickHeading");
  const shop = await (await browser.newContext()).newPage();
  const css = (l: Locator, prop: string) => l.evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), prop);

  // Every colour of the shop.
  const chosen = {
    primary: "#224488",
    primaryForeground: "#fffff0",
    accent: "#ffcc00",
    accentForeground: "#111111",
    surface: "#f0f4ff",
    panel: "#fffdf8",
    ink: "#101020",
    muted: "#404050",
    border: "#99aacc",
    sale: "#aa1111",
  };
  for (const [k, v] of Object.entries(chosen)) await colours.locator(`[name="${k}"]`).fill(v);
  await expect(colours.getByText("Menu bar and footer", { exact: true })).toHaveCSS(
    "background-color",
    rgbOf(chosen.primary),
  );
  // Nothing reaches visitors before it is saved.
  await shop.goto("/products");
  await expect(shop.locator("footer")).not.toHaveCSS("background-color", rgbOf(chosen.primary));
  await press(colours, "Save colours");
  await page.reload();
  await awake(page);
  for (const [k, v] of Object.entries(chosen)) await expect(colours.locator(`[name="${k}"]`)).toHaveValue(v);
  await shop.reload();
  await expect(shop.locator("footer")).toHaveCSS("background-color", rgbOf(chosen.primary));
  await expect(shop.locator(".theme-store").first()).toHaveCSS("background-color", rgbOf(chosen.surface));
  await expect(shop.locator("main h1")).toHaveCSS("color", rgbOf(chosen.ink));

  // The header.
  for (const [k, v] of Object.entries({ bg: "#1a1a2e", color: "#ffffff", navBg: "#ffe08a", navColor: "#1a1a1a" })) {
    await header.locator(`[name="${k}_default"]`).uncheck();
    await header.locator(`[name="${k}"]`).fill(v);
  }
  await header.locator('[name="logoDesktop"]').fill("150");
  await header.locator('[name="logoMobile"]').fill("80");
  await header.locator('[name="heightDesktop"]').fill("120");
  await header.locator('[name="heightMobile"]').fill("90");
  await header.locator('[name="layout"]').selectOption("center");
  await header.locator('[name="navAlign"]').selectOption("right");
  await header.getByRole("button", { name: "Add a link" }).click();
  const added = await header.getByRole("textbox", { name: /^Text of link/ }).count();
  await header.getByLabel(`Text of link ${added}`).fill("E2E offers");
  await header.getByLabel(`Address of link ${added}`).fill("javascript:alert(1)");
  await header.getByRole("button", { name: "Save header" }).click();
  await expect(header.getByRole("alert")).toContainText("start each link with");
  await header.getByLabel(`Address of link ${added}`).fill("/offers");
  await press(header, "Save header");
  await page.reload();
  await awake(page);
  await expect(header.locator('[name="heightDesktop"]')).toHaveValue("120");
  await expect(header.getByLabel(`Text of link ${added}`)).toHaveValue("E2E offers");

  const bar = shop.locator(".site-header-row");
  for (const path of ["/", "/products", "/product/sample-table-lamp"]) {
    for (const [width, height, zoom] of [
      [390, 90, "0.8"],
      [768, 120, "1.5"],
      [1366, 120, "1.5"],
    ] as const) {
      await shop.setViewportSize({ width, height: 900 });
      await shop.goto(path);
      await expect(bar.locator("..")).toHaveCSS("background-color", rgbOf("#1a1a2e"));
      expect((await bar.boundingBox())!.height).toBeGreaterThanOrEqual(height);
      expect(await css(shop.locator(".site-logo"), "zoom")).toBe(zoom);
      const logo = (await shop.locator(".site-logo").boundingBox())!;
      const cart = (await bar.getByRole("link", { name: /cart/i }).first().boundingBox())!;
      expect(logo.x + logo.width).toBeLessThanOrEqual(cart.x);
      await noSideways(shop);
    }
  }
  const nav = shop.getByRole("navigation", { name: "Main" });
  await expect(nav).toHaveCSS("background-color", rgbOf("#ffe08a"));
  await expect(nav.getByRole("link", { name: "E2E offers" })).toHaveCSS("color", rgbOf("#1a1a1a"));
  // Still at the top after scrolling, and the phone menu opens and closes with the new link in it.
  await shop.mouse.wheel(0, 600);
  await expect.poll(async () => (await bar.locator("..").boundingBox())!.y).toBeLessThanOrEqual(1);
  await shop.setViewportSize({ width: 390, height: 800 });
  await shop.getByRole("button", { name: /menu/i }).first().click();
  const drawer = shop.getByRole("dialog");
  await expect(drawer.getByRole("link", { name: "E2E offers" })).toBeVisible();
  await shop.keyboard.press("Escape");
  await expect(drawer).toHaveCount(0);

  // The footer: a blank text shows nothing, an emptied column goes with its heading.
  await footer.locator('[name="bg_default"]').uncheck();
  await footer.locator('[name="bg"]').fill("#202020");
  await footer.locator('[name="color_default"]').uncheck();
  await footer.locator('[name="color"]').fill("#fafafa");
  await footer.locator('[name="about"]').fill("");
  await footer.locator('[name="quickHeading"]').fill("");
  await footer.locator('[name="priceNote"]').fill("");
  await footer.locator('[name="copyright"]').fill("© {year} E2E shop");
  const help = footer.getByRole("group", { name: "Links under the second heading" });
  while (await help.getByRole("button", { name: /^Remove/ }).count())
    await help.getByRole("button", { name: "Remove link 1", exact: true }).click();
  await footer.locator('[name="social"]').uncheck();
  await press(footer, "Save footer");
  const foot = shop.locator("footer");
  for (const width of [390, 768, 1366]) {
    await shop.setViewportSize({ width, height: 900 });
    await shop.goto("/products");
    await expect(foot).toHaveCSS("background-color", rgbOf("#202020"));
    await expect(foot.getByText(`© ${new Date().getFullYear()} E2E shop`)).toHaveCSS("color", /oklab\(0\.985/);
    await noSideways(shop);
  }
  for (const gone of ["Quick Links", "Help", "All prices in Bangladeshi taka (৳)", "Settings test footer"])
    await expect(foot.getByText(gone, { exact: true })).toHaveCount(0);
  await expect(foot.getByRole("link", { name: "Track Order" })).toBeVisible();
  for (const h of await foot.locator("h2").all()) expect((await h.innerText()).trim()).not.toBe("");

  // Hiding, then the defaults again.
  await header.locator('[name="shown"]').uncheck();
  await header.locator('[name="bottomMenu"]').uncheck();
  await press(header, "Save header");
  await footer.locator('[name="shown"]').uncheck();
  await press(footer, "Save footer");
  await shop.reload();
  await expect(bar).toHaveCount(0);
  await expect(foot).toHaveCount(0);
  for (const [form, save] of [
    [header, "Save header"],
    [footer, "Save footer"],
    [colours, "Save colours"],
  ] as const) {
    await form.getByRole("button", { name: "Use the default settings" }).click();
    await press(form, save);
  }
  await shop.reload();
  await expect(bar).toBeVisible();
  await expect(foot).toHaveCSS("background-color", rgbOf("#0b4a37"));
  await expect(foot.getByText("Quick Links")).toBeVisible();
  await shop.context().close();
});

test("appearance: button size and shape, and the look of each kind of text", async ({ page, browser }) => {
  test.setTimeout(150_000);
  await signIn(page);
  await open(page, "appearance");
  await awake(page);
  const look = formWith(page, "ticker_text");
  const shop = await (await browser.newContext()).newPage();
  const main = shop.locator("main");
  const order = main.getByRole("button", { name: "অর্ডার করুন", exact: true }).first();
  const wanted = { size_desktop: "20", size_mobile: "18", height: "60", padX: "30", radius: "4" };
  await look.locator('[name="shape_default"]').uncheck();
  for (const [k, v] of Object.entries(wanted)) await look.locator(`[name="shape_${k}"]`).fill(v);
  await look.locator('[name="shape_weight"]').selectOption("800");
  await look.getByRole("button", { name: "Save buttons and top bar" }).click();
  await expect(look.getByRole("status")).toContainText("shows the new settings now");
  await page.reload();
  await awake(page);
  await expect(look.locator('[name="shape_height"]')).toHaveValue("60");
  for (const [width, size] of [
    [390, "18px"],
    [768, "20px"],
    [1366, "20px"],
  ] as const) {
    await shop.setViewportSize({ width, height: 900 });
    await shop.goto("/product/sample-table-lamp");
    for (const b of [order, main.getByRole("button", { name: "কার্টে যোগ করুন" }).first()]) {
      await expect(b).toHaveCSS("font-size", size);
      await expect(b).toHaveCSS("font-weight", "800");
      await expect(b).toHaveCSS("border-radius", "4px");
      await expect(b).toHaveCSS("padding-left", "30px");
      expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(60);
    }
    await noSideways(shop);
  }
  const price = main.locator(".t-amount .t-price").first();
  const before = await price.innerText();
  await order.click();
  await expect(shop).toHaveURL(/\/checkout/);
  await expect(shop.locator("#co-name")).toBeVisible();
  await look.locator('[name="shape_default"]').check();
  await look.getByRole("button", { name: "Save buttons and top bar" }).click();
  await expect(look.getByRole("status")).toBeVisible();

  // Each kind of text.
  const fonts = formWith(page, "bengali");
  const role = (name: string) => fonts.locator("details", { has: page.locator("summary", { hasText: name }) });
  const set = async (name: string, values: Record<string, string>, picks: Record<string, string> = {}) => {
    const box = role(name);
    await box.locator("summary").click();
    for (const [k, v] of Object.entries(picks)) await box.getByLabel(new RegExp(`^${k}`)).selectOption(v);
    for (const [k, v] of Object.entries(values)) await box.getByLabel(k, { exact: false }).fill(v);
  };
  await set(
    "Page titles",
    { "Size on computers": "44", "Size on phones": "26", "Line height": "130", "Letter spacing": "5" },
    { Weight: "700", Alignment: "center", Font: "poppins" },
  );
  await set("Body text", { "Size on computers": "18", "Size on phones": "15" });
  await set("Product titles", { "Size on computers": "30", "Size on phones": "21" }, { Weight: "600" });
  await set("Prices", { "Size on computers": "40", "Size on phones": "28" }, { Weight: "500" });
  await role("Prices").getByRole("checkbox", { name: "Original" }).uncheck();
  await role("Prices").getByLabel("Prices colour").fill("#7a0033");
  await expect(role("Prices").getByText("৳1,290").first()).toHaveCSS("font-size", "40px");
  await role("Page titles").getByLabel("Size on phones").fill("99");
  await fonts.getByRole("button", { name: "Save fonts" }).click();
  await expect(fonts.getByRole("status")).toHaveCount(0);
  await role("Page titles").getByLabel("Size on phones").fill("26");
  await fonts.getByRole("button", { name: "Save fonts" }).click();
  await expect(fonts.getByRole("status")).toContainText("uses these fonts now");
  await page.reload();
  await awake(page);
  await role("Page titles").locator("summary").click();
  await expect(role("Page titles").getByLabel("Size on computers")).toHaveValue("44");
  for (const [width, title, name, amount] of [
    [390, "26px", "21px", "28px"],
    [1366, "44px", "30px", "40px"],
  ] as const) {
    await shop.setViewportSize({ width, height: 900 });
    await shop.goto("/products");
    const h1 = shop.locator("main h1");
    await expect(h1).toHaveCSS("font-size", title);
    await expect(h1).toHaveCSS("font-weight", "700");
    await expect(h1).toHaveCSS("text-align", "center");
    await expect(h1).toHaveCSS("font-family", /Poppins/i);
    await noSideways(shop);
    await shop.goto("/product/sample-table-lamp");
    await expect(shop.locator("main h1")).toHaveCSS("font-size", name);
    await expect(price).toHaveCSS("font-size", amount);
    await expect(price).toHaveCSS("color", rgbOf("#7a0033"));
    await expect(price).toHaveText(before);
    await noSideways(shop);
  }
  await fonts.getByRole("button", { name: "Reset to original" }).click();
  await expect(fonts.getByRole("status")).toContainText("Back to the original fonts");
  await shop.reload();
  await expect(price).not.toHaveCSS("color", rgbOf("#7a0033"));
  await shop.context().close();
});

test("checkout: delivery charges and messages are used by the real checkout", async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page);
  await open(page, "checkout");
  page.on("dialog", (d) => d.accept());
  const charges = formWith(page, "zone");
  const fee = charges.getByLabel(/^Charge for/).first();
  await fee.fill("-5");
  await charges.getByRole("button", { name: "Save delivery charges" }).click();
  await expect(charges.getByRole("alert")).toContainText("Check the names, delivery charges");
  expect(await query("select id, base_fee, name, is_active from public.delivery_zones")).toEqual(zones);
  const all = await charges.getByLabel(/^Charge for/).count();
  for (let i = 0; i < all; i++)
    await charges
      .getByLabel(/^Charge for/)
      .nth(i)
      .fill("77");
  await charges.getByRole("button", { name: "Save delivery charges" }).click();
  await expect(charges.getByRole("status")).toHaveText("Delivery charges saved.");
  await page.reload();
  await expect(fee).toHaveValue("77");

  const messages = formWith(page, "thanksHeading");
  await messages.getByLabel("Show the delivery time").check();
  await messages.locator('[name="deliveryTime"]').fill("Settings test {min}-{max}");
  await messages.getByRole("button", { name: "Save messages" }).click();
  await expect(messages.getByRole("status")).toBeVisible();
  expect((await setting("storefront.ui")).ticker.text).toBe("Settings test bar");

  await page.goto("/product/sample-silicone-phone-case");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/checkout");
  await page.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  await expect(page.getByText(/৭৭|77/).first()).toBeVisible();
  await expect(page.getByText(/Settings test \d/).first()).toBeVisible();
});

test("checkout: delivery areas can be renamed, made free and switched off, and the shop follows at once", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await signIn(page);
  await open(page, "checkout");
  page.on("dialog", (d) => d.accept());
  const charges = formWith(page, "zone");
  const ids = Object.fromEntries(
    (await query("select code, id from public.delivery_zones")).map((z) => [z.code, z.id as string]),
  );
  const box = (field: string, code: string) => charges.locator(`[name="${field}-${ids[code]}"]`);
  const save = async (answer = "Delivery charges saved.") => {
    await charges.getByRole("button", { name: "Save delivery charges" }).click();
    await expect(charges.getByRole(answer.startsWith("Delivery") ? "status" : "alert")).toContainText(answer);
  };
  const shop = await (await browser.newContext()).newPage();
  const openForm = async () => {
    await shop.goto("/product/sample-silicone-phone-case");
    await shop
      .getByRole("button", { name: /^অর্ডার করুন$/ })
      .first()
      .click();
    await expect(shop.locator("#co-name")).toBeVisible();
  };
  const sums = shop.locator("dl").filter({ hasText: "সর্বমোট" });

  await box("fee", "dhaka_city").fill("0");
  await box("name", "dhaka_city").fill("E2E শহর");
  await box("fee", "outside_dhaka").fill("131");
  await save();
  await page.reload();
  await expect(box("name", "dhaka_city")).toHaveValue("E2E শহর");
  await openForm();
  await expect(shop.locator("label", { hasText: "ঢাকার বাইরে" })).toContainText("৳131");
  await expect(sums).toContainText("৳131");
  const city = shop.locator("label", { hasText: "E2E শহর" });
  await expect(city).toContainText("ফ্রি");
  await city.click();
  await expect(sums).toContainText(/ডেলিভারি চার্জ \(E2E শহর\)\s*ফ্রি/);

  // Switched off while this shopper has the form open: the order is refused, not charged for another area.
  await box("active", "dhaka_city").uncheck();
  await save();
  const phone = newPhone("013");
  await shop.locator("#co-name").fill("E2E Area");
  await shop.locator("#co-phone").fill(phone);
  await shop.locator("#co-address").fill("House 1, Road 2, Dhaka");
  await shop.getByRole("button", { name: /^অর্ডার নিশ্চিত করুন/ }).click();
  await expect(shop.getByText(/এই এলাকায় এখন ডেলিভারি দেওয়া হচ্ছে না/).first()).toBeVisible();
  expect(await query("select 1 from public.orders where phone = $1", [phone])).toHaveLength(0);
  await openForm();
  await expect(shop.getByRole("radio")).toHaveCount(1);
  await expect(shop.getByRole("radio", { name: /ঢাকার বাইরে/ })).toBeChecked();

  // The other way round, and never both.
  await box("active", "outside_dhaka").uncheck();
  await save("Keep delivery on");
  await box("active", "dhaka_city").check();
  await save();
  await openForm();
  await expect(shop.getByRole("radio")).toHaveCount(1);
  await expect(shop.getByRole("radio", { name: /E2E শহর/ })).toBeChecked();
  await expect(sums).toContainText("ফ্রি");
  await box("active", "outside_dhaka").check();
  await box("name", "dhaka_city").fill("Inside Dhaka city");
  await save();
  await shop.context().close();
});

test("checkout: a message left empty is not shown, and no standard text takes its place", async ({ page }) => {
  await signIn(page);
  await open(page, "checkout");
  await awake(page);
  const messages = formWith(page, "thanksHeading");
  const names = ["thanksHeading", "confirmMessage", "statusLine", "estimatedDelivery"];
  for (const name of names) await messages.locator(`[name="${name}"]`).fill("");
  await messages.getByRole("button", { name: "Save messages" }).click();
  await expect(messages.getByRole("status")).toBeVisible();
  await page.reload();
  for (const name of names) await expect(messages.locator(`[name="${name}"]`)).toHaveValue("");

  const number = await placeTestOrder("01990888302");
  const [{ id }] = await query("select tracking_token as id from public.orders where number = $1", [number]);
  await page.goto(`/order/${number}?t=${id}`);
  await expect(page.getByText(number).first()).toBeVisible();
  const text = await page.locator("main").innerText();
  for (const standard of Object.values(defaultUiSettings.texts).filter(Boolean))
    expect(text).not.toContain(standard.split("{")[0]!.trim());
  expect(await page.locator("main p").evaluateAll((all) => all.filter((p) => !p.textContent!.trim()).length)).toBe(0);
});

test("checkout: payment limits are validated and saved together", async ({ page }) => {
  await signIn(page);
  await open(page, "checkout");
  const form = formWith(page, "max_cod");
  await form.evaluate((f: HTMLFormElement) => (f.noValidate = true));
  await form.locator('[name="vat"]').fill("99");
  await form.getByRole("button", { name: "Save checkout settings" }).click();
  await expect(form.getByRole("alert")).toContainText("VAT");
  await form.locator('[name="vat"]').fill("0");
  await form.locator('[name="max_cod"]').fill("40000");
  await form.getByRole("button", { name: "Save checkout settings" }).click();
  await expect(form.getByRole("status")).toBeVisible();
  const rules = await setting("checkout.rules");
  expect(rules.max_cod_total).toBe(4_000_000);
  expect(rules).toHaveProperty("allow_guest_checkout");
  await form.locator('[name="cod"]').uncheck();
  page.once("dialog", (d) => d.dismiss());
  await form.getByRole("button", { name: "Save checkout settings" }).click();
  expect((await setting("checkout.payment_methods")).cod).toBe(true);
});

test("seo: title, share picture and Tag Manager are in the page the visitor gets", async ({ page }) => {
  await signIn(page);
  await open(page, "seo");
  const seo = formWith(page, "defaultTitle");
  await seo.locator('[name="defaultTitle"]').fill("Settings test title");
  await seo.getByLabel("Default share picture file").setInputFiles("public/samples/kettle.jpg");
  await expect(seo.locator('[name="ogImageUrl"]')).toHaveValue(/site-media/);
  await seo.getByRole("button", { name: "Save search settings" }).click();
  await expect(seo.getByRole("status")).toBeVisible();
  const gtm = formWith(page, "gtmId");
  await gtm.locator('[name="gtmEnabled"]').check();
  await gtm.locator('[name="gtmId"]').fill("<script>");
  await gtm.getByRole("button", { name: "Save tracking settings" }).click();
  await expect(gtm.getByRole("alert")).toContainText("GTM-");
  await page.getByRole("button", { name: "Ask Google about the container" }).click();
  await expect(page.getByText("Tag Manager is off. Switch it on and save first.")).toBeVisible();
  await gtm.locator('[name="gtmId"]').fill("gtm-test123");
  await gtm.getByRole("button", { name: "Save tracking settings" }).click();
  await expect(gtm.getByRole("status")).toBeVisible();
  await expect(page.getByText("On: GTM-TEST123")).toBeVisible();
  const visitor = await page.context().browser()!.newContext();
  const shop = await visitor.newPage();
  await shop.goto("/");
  await expect(shop).toHaveTitle("Settings test title");
  await expect(shop.locator('meta[property="og:image"]')).toHaveAttribute("content", /site-media/);
  await visitor.close();
});

test("notifications: the owner's text is checked, saved and used on the order page", async ({ page }) => {
  const number = await placeTestOrder("01990888301");
  await signIn(page);
  await open(page, "notifications");
  const form = formWith(page, "received.text");
  const text = form.locator('[name="received.text"]');
  const save = form.getByRole("button", { name: "Save messages" });
  await text.fill("Dear {{name}}, order {{numbr}} is here.");
  await expect(form.getByText("The shop has no detail called {{numbr}}.")).toBeVisible();
  await save.click();
  await expect(form.getByRole("alert")).toContainText("Order received: the shop has no detail called {{numbr}}.");
  await text.fill("Dear {{name}}, we have order {{number}}.\nCode: {{tracking_code}}");
  await expect(form.getByText("Dear রহিম উদ্দিন, we have order #10001.")).toBeVisible();
  await form.locator('[name="cancelled.on"]').uncheck();
  await save.click();
  await expect(form.getByRole("status")).toContainText("Saved");
  // Only what was changed is stored, so the other texts keep following the standard ones.
  const saved = await setting("customer_messages");
  expect(Object.keys(saved).filter((k) => "text" in saved[k])).toEqual(["received"]);
  expect(saved.cancelled.on).toBe(false);
  await page.reload();
  await expect(text).toHaveValue(/we have order/);

  // The line about a tracking code is left out: this order has no parcel yet.
  await page.goto(`/admin/orders/${number}`);
  await expect(page.getByText(`Dear E2E Buyer, we have order #${number}.`, { exact: true })).toBeVisible();
  await query("update public.orders set status = 'cancelled' where number = $1", [number]);
  await page.reload();
  await expect(page.getByText(/“Cancelled” is turned off/)).toBeVisible();

  await open(page, "notifications");
  await form.getByRole("button", { name: "Use the standard text" }).first().click();
  await expect(text).toHaveValue(/আমরা পেয়েছি/);
  await save.click();
  await expect(form.getByRole("status")).toContainText("Saved");
  expect((await setting("customer_messages")).received).toEqual({ on: true });
});

test("status sections open, and never show a secret", async ({ page }) => {
  await signIn(page);
  for (const [tab, text] of [
    ["couriers", "Delivery update token (webhook)"],
    ["notifications", "Not available yet"],
    ["security", "Limits against misuse"],
    ["performance", "System health"],
    ["fraud", "Last 30 days"],
    ["backup", "Running version"],
  ]) {
    await open(page, tab);
    await expect(page.getByText(text).first()).toBeVisible();
    const html = await page.content();
    // Compared as yes or no, so a failure doesn't print the page with the key in it.
    expect(html.includes("fake-key-"), `a courier key is in the ${tab} section`).toBe(false);
    const db = process.env.SUPABASE_SECRET_KEY;
    expect(!!db && html.includes(db), `the database key is in the ${tab} section`).toBe(false);
  }
  await open(page, "performance");
  await page.getByRole("button", { name: "Refresh the storefront now" }).click();
  await expect(page.getByText("The next visit to each page loads fresh data.")).toBeVisible();
});

test("performance: problems the server noted are listed for the owner, not for other staff", async ({
  page,
  request,
}) => {
  await query("select public.note_problem('courier', 'Book with Steadfast', 'E2E: no answer', 'abc123')");
  await query("select public.note_problem('courier', 'Book with Steadfast', 'E2E: no answer', 'abc123')");
  await signIn(page);
  await open(page, "performance");
  const row = page.getByRole("listitem").filter({ hasText: "E2E: no answer" });
  await expect(row).toContainText("Courier: Book with Steadfast");
  await expect(row).toContainText("2 times");
  await query("delete from public.problem_log where message = 'E2E: no answer'");
  // What an uptime service asks: yes or no, nothing else.
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ ok: true });
});

test("backup: pausing stops new orders and reopening allows them; only a Super Admin can do it", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  await signIn(page, "admin");
  await open(page, "backup");
  await expect(page.getByRole("switch", { name: /Pause new orders/ })).toBeDisabled();

  // The shopper is already on a filled-in checkout page when orders are paused.
  const shop = await (await browser.newContext()).newPage();
  await shop.goto("/product/sample-silicone-phone-case");
  await shop.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await shop.goto("/checkout");
  await shop.locator("#co-name").fill("Pause Tester");
  await shop.locator("#co-phone").fill("01799000123");
  await shop.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  await shop.locator("#co-address").fill("House 10, Road 5, Dhanmondi");
  await expect(shop.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();

  const orders = async () =>
    Number((await query("select count(*) from public.orders where customer_name = 'Pause Tester'"))[0].count);
  const earlier = await orders();
  const boss = await (await browser.newContext()).newPage();
  await signIn(boss);
  boss.on("dialog", (d) => d.accept());
  await open(boss, "backup");
  const form = formWith(boss, "ordersPaused");
  await form.getByRole("switch").check();
  await form.locator('[name="message"]').fill("Settings test pause");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("status")).toHaveText("New orders are paused now.");

  await shop.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect(shop.getByText("Settings test pause").first()).toBeVisible();
  expect(await orders()).toBe(earlier);
  await boss.goto("/");
  await expect(boss.getByText("Settings test pause")).toBeVisible();

  await open(boss, "backup");
  await form.getByRole("switch").uncheck();
  await form.getByRole("button", { name: "Save" }).click();
  await expect(form.getByRole("status")).toHaveText("The shop is taking orders.");
  await shop.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  await expect.poll(orders, { timeout: 20_000 }).toBe(earlier + 1);
  await shop.context().close();
  await boss.context().close();
});

test("staff without the settings permission can't open it", async ({ page }) => {
  await signIn(page, "support");
  await open(page, "backup");
  await expect(page.getByText(/have access/).first()).toBeVisible();
});

test("phone: every section fits a small screen", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  test.setTimeout(90_000);
  await signIn(page);
  await open(page, "general");
  const links = page.getByRole("navigation", { name: "Settings sections" }).getByRole("link");
  await expect(links).toHaveCount(10);
  const hrefs = await links.evaluateAll((a) => a.map((x) => x.getAttribute("href")!));
  for (const href of hrefs) {
    await page.goto(href);
    await expect(page.locator("main h2:visible, h2:visible").first()).toBeVisible();
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect([href, over]).toEqual([href, 0]);
    // The chosen section is scrolled into view in the row at the top.
    await expect(page.locator('nav[aria-label="Settings sections"] [aria-current="page"]:visible')).toBeInViewport({
      ratio: 0.9,
    });
  }
});
