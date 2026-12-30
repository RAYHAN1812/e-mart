import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { adminNav } from "../src/lib/admin/nav";

test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL || !process.env.E2E_DATA, "Needs the local stack");
test.describe.configure({ mode: "serial" });
const owner = "e2e-grid-owner@pasara.local";

async function query(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows;
  } finally {
    await c.end();
  }
}
test.beforeAll(async () => {
  await query(
    `with u as (insert into auth.users (email) values ($1) on conflict (email) do update set email = excluded.email returning id)
     insert into public.staff_members (user_id, role_id) select u.id, r.id from u, public.roles r where r.key = 'super_admin'
     on conflict (user_id) do nothing`,
    [owner],
  );
});

async function signIn(page: Page) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(owner);
  await page.getByLabel("Password").fill(process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Dashboard|Welcome/ })).toBeVisible();
}

test("every menu link on a phone opens its page and closes the menu", async ({ page, isMobile }) => {
  test.skip(!isMobile, "Desktop has a fixed sidebar");
  test.setTimeout(120_000);
  await signIn(page);
  const menu = page.locator("details", { has: page.getByText("Menu", { exact: true }) });
  for (const { href, label } of adminNav.flatMap((g) => g.items)) {
    await menu.locator("summary").click();
    await menu.getByRole("link", { name: label, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${href}(\\?.*)?$`), { timeout: 15_000 });
    await expect(menu).not.toHaveAttribute("open");
    // Earlier pages stay in the document but hidden, so look for the visible heading.
    await expect(page.getByRole("main").getByRole("heading", { level: 1 }).filter({ visible: true })).toHaveCount(1);
    await expect(page.getByText(/Something went wrong|can't be found/).filter({ visible: true })).toHaveCount(0);
  }
});

const px = (page: Page, sel: string) =>
  page
    .locator(sel)
    .first()
    .evaluate((e) => getComputedStyle(e).fontSize);
const columns = (page: Page) =>
  page
    .locator("ul.pgl:not(.pgl-rail)")
    // The list arrives hidden and is then swapped in; a hidden grid has no real columns to count.
    .filter({ visible: true })
    .evaluate((e) => getComputedStyle(e).gridTemplateColumns.split(" ").length);

test("a saved grid look reaches /products only, on phone and desktop, and resets", async ({ page, isMobile }) => {
  test.skip(isMobile, "Runs once and checks both sizes itself");
  test.setTimeout(120_000);
  await signIn(page);
  await page.goto("/admin/settings?tab=appearance");
  const form = page.locator("form", { has: page.getByText("Grid layout") });
  await form.getByLabel("Desktop columns").selectOption("5");
  await form.getByLabel("Mobile columns").selectOption("2");
  // Every supported column count, in the live preview.
  for (const [mode, label, counts] of [
    ["mobile", "Mobile columns", [1, 2]],
    ["tablet", "Tablet columns", [2, 3, 4]],
    ["desktop", "Desktop columns", [2, 3, 4, 6, 5]],
  ] as const) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    for (const n of counts) {
      await form.getByLabel(label).selectOption(String(n));
      expect([mode, await columns(page)]).toEqual([mode, n]);
    }
  }
  const sale = form.locator("fieldset", { hasText: "Sale price" });
  // Typing a two-digit number key by key must give that number.
  await sale.getByLabel("Desktop and tablet size (px)").click({ clickCount: 3 });
  await page.keyboard.type("26");
  await sale.getByLabel("Mobile size (px)").click({ clickCount: 3 });
  await page.keyboard.type("15");
  await expect(form.getByText("You have unsaved changes.")).toBeVisible();

  // Leaving with unsaved changes asks first; "no" stays.
  page.once("dialog", (d) => d.dismiss());
  await page
    .getByRole("navigation", { name: "Admin" })
    .first()
    .getByRole("link", { name: "Orders", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/settings/);

  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByText(/^Saved\./)).toBeVisible();
  await expect(form.getByLabel("Desktop columns")).toHaveValue("5"); // the boxes keep showing what was saved
  await page.reload();
  await expect(sale.getByLabel("Mobile size (px)")).toHaveValue("15");
  await expect(form.getByLabel("Desktop columns")).toHaveValue("5");

  const sized = "ul.pgl li:has(s) .pc-price > span:first-child";
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/products");
  expect(await columns(page)).toBe(5);
  expect(await px(page, sized)).toBe("26px");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await columns(page)).toBe(2);
  expect(await px(page, sized)).toBe("15px");
  // The whole name, and the price on its own line below, inside the card.
  const card = page.locator("ul.pgl li:has(s)").first();
  const [name, price, box] = await Promise.all([
    card.locator(".pc-name").boundingBox(),
    card.locator(".pc-price").boundingBox(),
    card.boundingBox(),
  ]);
  expect(price!.y).toBeGreaterThanOrEqual(name!.y + name!.height);
  const cut = await page
    .locator("ul.pgl .pc-name")
    .evaluateAll((all) =>
      all
        .filter((e) => getComputedStyle(e).overflowY !== "visible" || getComputedStyle(e).webkitLineClamp !== "none")
        .map((e) => e.textContent),
    );
  expect(cut).toEqual([]);
  expect(price!.x + price!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const [cat] = await query("select slug from categories where is_active limit 1");
  for (const other of ["/", `/category/${cat.slug}`, "/search?q=sample", "/offers"]) {
    await page.goto(other);
    await expect(page.locator("ul.pgl")).toHaveCount(0);
  }

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/admin/settings?tab=appearance");
  await form.getByRole("button", { name: "Use the default look" }).click();
  await expect(form.getByText("Reset to the built-in look.")).toBeVisible();
  await expect(form.getByLabel("Desktop columns")).toHaveValue("4");
  await page.goto("/products");
  await expect(page.locator("ul.pgl")).toHaveCount(0);
});

test("every card setting is used on /products at each screen size, and Undo brings back what was saved", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Runs once and checks every size itself");
  test.setTimeout(240_000);
  await signIn(page);
  await page.goto("/admin/settings?tab=appearance");
  const form = page.locator("form", { has: page.getByText("Grid layout") });
  const group = (name: string) => form.locator("fieldset", { has: page.getByText(name, { exact: true }) });
  // Choosing a colour is enough: "Default" switches itself off.
  const colour = async (name: string, label: string, value: string) => {
    const box = group(name).getByLabel(label, { exact: true });
    await box.fill(value);
    await expect(box.locator("xpath=..").getByRole("checkbox")).not.toBeChecked();
  };
  const numbers: [string, Record<string, number>][] = [
    [
      "Grid layout",
      {
        "Horizontal gap, desktop and tablet (px)": 21,
        "Vertical gap, desktop and tablet (px)": 23,
        "Mobile gap (px)": 5,
      },
    ],
    ["Product title", { "Desktop size (px)": 19, "Mobile size (px)": 12, "Line height (%)": 150 }],
    ["Regular price (no discount)", { "Desktop and tablet size (px)": 25, "Mobile size (px)": 13 }],
    ["Sale price (discounted products)", { "Desktop and tablet size (px)": 27, "Mobile size (px)": 14 }],
    ["Original (previous) price, shown struck through", { "Desktop and tablet size (px)": 17, "Mobile size (px)": 11 }],
    [
      "Order button (অর্ডার করুন)",
      {
        "Corner radius (px)": 17,
        "Desktop font size (px)": 18,
        "Mobile font size (px)": 12,
        "Desktop height (px)": 52,
        "Mobile height (px)": 44,
        "Horizontal padding (px)": 9,
        "Vertical padding (px)": 3,
      },
    ],
    ["Product picture", { "Space around (px)": 7, "Corners (px)": 11 }],
    ["Card", { "Border width (px)": 3, "Corner radius (px)": 15, "Hover transition (ms)": 350, "Padding (px)": 13 }],
  ];
  for (const [name, boxes] of numbers)
    for (const [label, value] of Object.entries(boxes)) await group(name).getByLabel(label).fill(String(value));
  await form.getByLabel("Desktop columns").selectOption("5");
  await form.getByLabel("Tablet columns").selectOption("4");
  await form.getByLabel("Mobile columns").selectOption("2");
  await group("Product title").getByLabel("Weight").selectOption("800");
  await group("Product title").getByLabel("Alignment").selectOption("center");
  await group("Product title").getByLabel("Font").selectOption("serif");
  await group("Regular price (no discount)").getByLabel("Weight").selectOption("500");
  await group("Sale price (discounted products)").getByLabel("Weight").selectOption("600");
  await group("Original (previous) price, shown struck through").getByLabel("Weight").selectOption("500");
  await group("Order button (অর্ডার করুন)").getByLabel("Font weight").selectOption("800");
  await group("Card").getByLabel("Hover shadow").selectOption("strong");
  await group("Product picture").getByLabel("Shape").selectOption("4/3");
  await group("Product picture").getByLabel("Display").selectOption("cover");
  await group("Discount label").getByLabel("Price alignment, desktop and tablet").selectOption("center");
  await colour("Discount label", "Background", "#770077");
  await colour("Discount label", "Text colour", "#eeffff");
  await colour("Product title", "Text colour", "#110011");
  await colour("Regular price (no discount)", "Colour", "#220022");
  await colour("Sale price (discounted products)", "Colour", "#330033");
  await colour("Original (previous) price, shown struck through", "Colour", "#440044");
  await colour("Order button (অর্ডার করুন)", "Background", "#550055");
  await colour("Order button (অর্ডার করুন)", "Text colour", "#ffffee");
  await colour("Card", "Background", "#fffffe");
  await colour("Card", "Border colour", "#660066");
  // Numbers outside the limits are put back inside them.
  await group("Card").getByLabel("Padding (px)").fill("900");
  await group("Card").getByLabel("Padding (px)").blur();
  await expect(group("Card").getByLabel("Padding (px)")).toHaveValue("32");
  await group("Card").getByLabel("Padding (px)").fill("13");

  const css = (at: ReturnType<typeof page.locator>, names: string[]) =>
    at
      .first()
      .evaluate((e, keys) => Object.fromEntries(keys.map((k) => [k, getComputedStyle(e).getPropertyValue(k)])), names);
  /** Everything staff can set, as the browser draws it. */
  const read = async (withRegular = true) => {
    const list = page.locator("ul.pgl").filter({ visible: true });
    const card = list.locator(".pcard");
    const font = ["font-size", "font-weight", "color"];
    return {
      grid: await css(list, ["column-gap", "row-gap"]),
      card: await css(card, [
        "background-color",
        "border-top-color",
        "border-top-width",
        "border-radius",
        "padding-top",
        "transition-duration",
      ]),
      title: await css(card.locator(".pc-name"), [...font, "text-align", "line-height"]),
      regular: withRegular ? await css(list.locator("li:not(:has(s)) .pc-price > span:first-child"), font) : undefined,
      sale: await css(list.locator("li:has(s) .pc-price > span:first-child"), font),
      image: await css(card.locator("[data-card-image]"), ["border-radius"]),
      shape: await card
        .locator("[data-card-image]")
        .first()
        .evaluate((e) => Math.round((e.clientWidth / e.clientHeight) * 10) / 10),
      picture: await css(card.locator("[data-card-image] img"), ["object-fit", "padding-top"]),
      discount: await css(list.locator("[data-card-discount]"), ["background-color", "color"]),
      align: await css(card.locator(".pc-price"), ["justify-content", "column-gap"]),
      original: await css(list.locator("li s"), [...font, "text-decoration-line"]),
      button: await css(card.locator('[aria-label^="অর্ডার করুন"]'), [
        ...font,
        "background-color",
        "border-radius",
        "min-height",
        "padding-left",
        "padding-top",
      ]),
    };
  };
  const wanted = (phone: boolean) => ({
    grid: phone ? { "column-gap": "5px", "row-gap": "5px" } : { "column-gap": "21px", "row-gap": "23px" },
    card: {
      "background-color": "rgb(255, 255, 254)",
      "border-top-color": "rgb(102, 0, 102)",
      "border-top-width": "3px",
      "border-radius": "15px",
      "padding-top": "13px",
      "transition-duration": "0.35s",
    },
    title: {
      "font-size": phone ? "12px" : "19px",
      "font-weight": "800",
      color: "rgb(17, 0, 17)",
      "text-align": "center",
      "line-height": phone ? "18px" : "28.5px",
    },
    regular: { "font-size": phone ? "13px" : "25px", "font-weight": "500", color: "rgb(34, 0, 34)" },
    sale: { "font-size": phone ? "14px" : "27px", "font-weight": "600", color: "rgb(51, 0, 51)" },
    image: { "border-radius": "11px" },
    shape: 1.3,
    picture: { "object-fit": "cover", "padding-top": "7px" },
    discount: { "background-color": "rgb(119, 0, 119)", color: "rgb(238, 255, 255)" },
    align: { "justify-content": phone ? expect.any(String) : "center", "column-gap": phone ? "8px" : "10px" },
    original: {
      "font-size": phone ? "11px" : "17px",
      "font-weight": "500",
      color: "rgb(68, 0, 68)",
      "text-decoration-line": "line-through",
    },
    button: {
      "font-size": phone ? "12px" : "18px",
      "font-weight": "800",
      color: "rgb(255, 255, 238)",
      "background-color": "rgb(85, 0, 85)",
      "border-radius": "17px",
      "min-height": phone ? "44px" : "52px",
      "padding-left": "9px",
      "padding-top": "3px",
    },
  });
  // The preview shows the choices before they are saved.
  for (const mode of ["desktop", "mobile"]) {
    await page.getByRole("button", { name: mode, exact: true }).click();
    expect(await read(), `preview ${mode}`).toEqual(wanted(mode === "mobile"));
  }
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByText(/^Saved\./)).toBeVisible();
  await form.getByLabel("Desktop columns").selectOption("2");
  await group("Card").getByLabel("Padding (px)").fill("0");
  await form.getByRole("button", { name: "Undo changes" }).click();
  await expect(form.getByLabel("Desktop columns")).toHaveValue("5");
  await expect(group("Card").getByLabel("Padding (px)")).toHaveValue("13");
  // Text in the colour of the button is refused, also when the other colour is the standard one.
  const button = group("Order button (অর্ডার করুন)");
  await button.getByLabel("Text colour", { exact: true }).fill("#ff7a00");
  await button.getByLabel("Background", { exact: true }).locator("xpath=..").getByRole("checkbox").check();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByRole("alert")).toContainText("too close");
  await form.getByRole("button", { name: "Undo changes" }).click();

  await page.goto("/products");
  for (const [width, count] of [
    [1366, 5],
    [820, 4],
    [390, 2],
  ] as const) {
    await page.setViewportSize({ width, height: 900 });
    expect(await columns(page)).toBe(count);
    expect(await read(), `shop ${width}`).toEqual(wanted(width === 390));
    const first = page.locator("ul.pgl .pcard").first();
    await first.hover();
    await expect(first).toHaveCSS("box-shadow", /14px 40px -6px/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
  // Used on the whole shop: every kind of product list shows the same choices, also for a product added just now.
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/admin/settings?tab=appearance");
  const scope = form.getByLabel("Where this look is used");
  await scope.selectOption("all");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByText(/^Saved\./)).toBeVisible();
  await page.reload();
  await expect(scope).toHaveValue("all");
  const [cat] = await query(
    `select c.slug from categories c join products p on p.category_id = c.id
     where p.slug = 'sample-canvas-sneakers'`,
  );
  const added = `zz${Date.now().toString(36)}`;
  await query(
    `insert into products (slug, name, category_id, status) select $1::text, $1::text, category_id, 'active' from products
     where slug = 'sample-canvas-sneakers'`,
    [added],
  );
  await query(
    `insert into product_variants (product_id, title, price, is_active, position, sku)
     select id, 'One', 77700, true, 0, $1::text from products where slug = $1::text`,
    [added],
  );
  for (const path of ["/", "/products", `/c/${cat.slug}`, "/search?q=sample", "/offers"]) {
    await page.goto(path);
    for (const [width, count] of [
      [1366, 5],
      [820, 4],
      [390, 2],
    ] as const) {
      await page.setViewportSize({ width, height: 900 });
      const at = `${path} ${width}`;
      expect.soft(await columns(page), at).toBe(count);
      const { regular, ...shown } = await read(path !== "/offers");
      const { regular: price, ...choices } = wanted(width === 390);
      expect.soft(shown, at).toEqual(choices);
      if (regular) expect.soft(regular, at).toEqual(price);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), at).toBeLessThanOrEqual(0);
    }
  }
  await page.goto(`/search?q=${added}`);
  await expect(page.locator("ul.pgl .pc-name")).toHaveCSS("font-size", "12px");
  await expect(page.locator("ul.pgl .pcard")).toHaveCSS("border-top-color", "rgb(102, 0, 102)");
  await query("delete from products where slug = $1", [added]);

  // The largest sizes and a small phone: nothing leaves its card or lies on top of something else.
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/admin/settings?tab=appearance");
  await group("Product title").getByLabel("Desktop size (px)").fill("28");
  await group("Product title").getByLabel("Mobile size (px)").fill("24");
  for (const kind of ["Regular price (no discount)", "Sale price (discounted products)"]) {
    await group(kind).getByLabel("Desktop and tablet size (px)").fill("40");
    await group(kind).getByLabel("Mobile size (px)").fill("32");
  }
  await button.getByLabel("Desktop font size (px)").fill("22");
  await button.getByLabel("Mobile font size (px)").fill("20");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByText(/^Saved\./)).toBeVisible();
  for (const path of ["/", "/products"]) {
    await page.goto(path);
    for (const width of [1366, 820, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      const broken = await page.locator("ul.pgl .pcard").evaluateAll((cards) =>
        cards.flatMap((card) => {
          const box = card.getBoundingClientRect();
          if (!box.width) return [];
          const parts = [".pc-name", ".pc-price", ".t-btn"].map((s) => card.querySelector(s)).filter((e) => e !== null);
          const rects = parts.map((e) => e.getBoundingClientRect());
          // On a computer a long name ends in "…" after two lines, which is wanted, so only its box counts.
          const out = parts.filter(
            (e, i) => rects[i].right > box.right + 1 || (i > 0 && e.scrollWidth > e.clientWidth + 1),
          );
          const [name, price] = rects;
          const over = name.right > price.left + 1 && name.bottom > price.top + 1;
          const label = card.querySelector(".t-btn span");
          const cut = !!label && label.scrollWidth > label.clientWidth + 1;
          return out.length || over || cut ? [`${card.textContent} out=${out.length} over=${over} cut=${cut}`] : [];
        }),
      );
      expect.soft(broken.slice(0, 3), `${path} ${width}`).toEqual([]);
    }
  }
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/admin/settings?tab=appearance");
  await scope.selectOption("products");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByText(/^Saved\./)).toBeVisible();

  // Own words on the button, on All Products only. Saving again right after a save, and a reset after that, both work.
  await page.goto("/admin/settings?tab=appearance");
  const saved = form.getByText(/^Saved\./);
  const words = form.getByLabel(/^Button text/);
  await words.fill("E2E Buy");
  await expect(page.locator("ul.pgl .t-btn").first()).toHaveText("E2E Buy");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saved).toBeVisible();
  await form.getByLabel("Desktop columns").selectOption("3");
  await expect(saved).toBeHidden();
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(saved).toBeVisible();
  const shop = await page.context().newPage();
  await shop.setViewportSize({ width: 1366, height: 900 });
  await shop.goto("/products");
  await expect(shop.locator("ul.pgl .t-btn").first()).toHaveText("E2E Buy");
  expect(await columns(shop)).toBe(3);
  await shop.goto("/");
  await expect(shop.getByText("E2E Buy")).toHaveCount(0);
  // For the whole shop, without discount labels: the home page takes the look too.
  await form.getByLabel("Where this look is used").selectOption("all");
  await group("Discount label").getByLabel("Show").selectOption("false");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByText("You have unsaved changes.")).toBeHidden();
  for (const path of ["/", "/products", "/offers"]) {
    await shop.goto(path);
    await expect(shop.locator("ul.pgl .t-btn").first(), path).toHaveText("E2E Buy");
    await expect(shop.locator("[data-card-discount]")).toHaveCount(0);
    for (const width of [390, 1366]) {
      await shop.setViewportSize({ width, height: 900 });
      expect(await shop.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
    }
  }
  await form.getByLabel("Where this look is used").selectOption("products");
  await words.fill("");
  await form.getByRole("button", { name: "Save", exact: true }).click();
  await expect(form.getByText("You have unsaved changes.")).toBeHidden();
  await shop.goto("/products");
  await expect(shop.locator("ul.pgl .t-btn").first()).toHaveText("অর্ডার করুন");
  await form.getByRole("button", { name: "Use the default look" }).click();
  await expect(form.getByText("Reset to the built-in look.")).toBeVisible();
  await shop.goto("/products");
  await expect(shop.locator("ul.pgl")).toHaveCount(0);
  await shop.close();
});

test("the two optional product lines save, show, update and clear independently", async ({ page, isMobile }) => {
  test.skip(isMobile, "The editor is tested on desktop");
  test.setTimeout(90_000);
  await signIn(page);
  const slug = "sample-ceramic-mug-set";
  const [product] = await query("select id, name from products where slug = $1", [slug]);
  const save = async (status: string, delivery: string) => {
    await page.goto(`/admin/products/${product.id}`);
    await page.getByLabel(/^Status line/).fill(status);
    await page.getByLabel(/^Estimated delivery line/).fill(delivery);
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect
      .poll(async () => {
        const [r] = await query("select status_line, estimated_delivery_line from products where id = $1", [
          product.id,
        ]);
        return [r.status_line, r.estimated_delivery_line];
      })
      .toEqual([status || null, delivery || null]);
    await page.goto(`/product/${slug}`);
    await expect(page.getByRole("heading", { level: 1, name: product.name })).toBeVisible();
  };
  const status = page.getByText(/^বর্তমান অবস্থা:/);
  const delivery = page.getByText(/^আনুমানিক ডেলিভারি:/);
  await save("স্টকে আছে", "");
  await expect(status).toHaveText("বর্তমান অবস্থা: স্টকে আছে");
  await expect(delivery).toHaveCount(0);
  await save("স্টকে আছে", "৩–৫ দিনের মধ্যে");
  await expect(delivery).toHaveText("আনুমানিক ডেলিভারি: ৩–৫ দিনের মধ্যে");
  await save("", "৩–৫ দিনের মধ্যে");
  await expect(status).toHaveCount(0);
  await expect(delivery).toHaveCount(1);
  await save("", "");
  await expect(status).toHaveCount(0);
  await expect(delivery).toHaveCount(0);
});
