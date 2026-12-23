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
    .locator("ul.pgl")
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
  // Name on the left, price on the right, starting on the same line, inside the card.
  const card = page.locator("ul.pgl li:has(s)").first();
  const [name, price, box] = await Promise.all([
    card.locator(".pc-name").boundingBox(),
    card.locator(".pc-price").boundingBox(),
    card.boundingBox(),
  ]);
  expect(price!.x).toBeGreaterThanOrEqual(name!.x + name!.width);
  expect(Math.abs(price!.y - name!.y)).toBeLessThan(8);
  expect(price!.x + price!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  const [cat] = await query("select slug from categories where is_active limit 1");
  for (const other of ["/", `/category/${cat.slug}`, "/search?q=sample", "/offers"]) {
    await page.goto(other);
    await expect(page.locator("ul.pgl")).toHaveCount(0);
  }

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto("/admin/settings?tab=appearance");
  await form.getByRole("button", { name: "Reset to default look" }).click();
  await expect(form.getByText("Reset to the built-in look.")).toBeVisible();
  await expect(form.getByLabel("Desktop columns")).toHaveValue("4");
  await page.goto("/products");
  await expect(page.locator("ul.pgl")).toHaveCount(0);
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
