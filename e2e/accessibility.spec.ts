import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { ensureStaff, staffSignIn } from "./staff";

// Checks the pages against WCAG 2.2 level A and AA, plus what a scan can't see: keyboard use, focus and moving parts.
test.skip(!process.env.E2E_DATA, "Needs sample storefront data (E2E_DATA=1)");

const RULES = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const ITEM = {
  variantId: "c6374d49-4fad-55c7-b32c-68b1f214455d",
  productId: "301fe473-3f27-58bf-ad3c-1e80451a1538",
  quantity: 2,
};

async function expectNoFindings(page: Page, path: string) {
  await page.goto(path);
  // Placeholders have no text to check, so wait for the real content.
  await expect.poll(() => page.locator("main .animate-pulse").count()).toBe(0);
  const { violations } = await new AxeBuilder({ page }).withTags(RULES).analyze();
  const found = violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.html.slice(0, 160)).join(" | ")}`);
  expect.soft(found, path).toEqual([]);
}

const withCart = (page: Page) =>
  page.addInitScript((line) => {
    localStorage.setItem("pasara.cart.v1", JSON.stringify([line]));
  }, ITEM);

test.describe("no findings", () => {
  // Without movement nothing is half faded in when the colours are measured.
  test.use({ contextOptions: { reducedMotion: "reduce" } });

  test("shop pages", async ({ page }) => {
    for (const path of ["/", "/products", "/c/sample-electronics", "/product/sample-cotton-shirt", "/search?q=sample"])
      await expectNoFindings(page, path);
  });

  test("ordering pages", async ({ page }) => {
    await withCart(page);
    for (const path of ["/cart", "/checkout", "/track-order", "/account/login"]) await expectNoFindings(page, path);
  });

  test("information pages", async ({ page }) => {
    for (const path of ["/contact", "/faq", "/terms", "/privacy-policy", "/return-refund-policy", "/no-such-page"])
      await expectNoFindings(page, path);
  });

  test("admin pages", async ({ page }) => {
    test.skip(!process.env.E2E_AUTH, "Needs sign-in (E2E_AUTH=1)");
    test.setTimeout(60_000);
    const owner = "e2e-a11y-owner@pasara.local";
    await ensureStaff({ [owner]: "super_admin" });
    await staffSignIn(page, owner);
    for (const path of [
      "/admin",
      "/admin/orders",
      "/admin/incomplete-orders",
      "/admin/products/new",
      "/admin/landing-pages/new",
      "/admin/couriers",
      "/admin/import-export",
      "/admin/reports",
      "/admin/settings?tab=appearance",
    ])
      await expectNoFindings(page, path);
  });
});

test("everything the Tab key reaches stays in sight, forwards and backwards", async ({ page }) => {
  await page.goto("/products");
  const hidden = () =>
    page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      const r = e.getBoundingClientRect();
      const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
      return e === document.body || (at && (e.contains(at) || at.contains(e))) ? null : e.outerHTML.slice(0, 120);
    });
  // Start at the first product: the header itself always stays on the screen.
  await page.locator("article a").first().focus();
  for (const key of ["Tab", "Shift+Tab"])
    for (let i = 0; i < 22; i++) {
      await page.keyboard.press(key);
      expect(await hidden(), `${key} ${i + 1}`).toBeNull();
    }
});

test("the checkout takes the shopper to the first field that is wrong and says why", async ({ page }) => {
  await withCart(page);
  await page.goto("/checkout");
  const order = page.getByRole("button", { name: /অর্ডার/ }).last();
  await expect(order).toBeEnabled();
  await order.click();
  await expect(page.locator("#co-name")).toBeFocused();
  await expect(page.locator("#co-name")).toHaveAccessibleDescription("আপনার নাম লিখুন");
  await page.locator("#co-name").fill("Test Buyer");
  await page.locator("#co-phone").fill("01712345678");
  await order.click();
  await expect(page.locator("#co-address")).toBeFocused();
  await expect(page.locator("#co-address")).toHaveAccessibleDescription("আপনার সম্পূর্ণ ঠিকানা লিখুন");
});

test("moving parts can be stopped", async ({ page }) => {
  await page.goto("/");
  const track = page.locator(".announcement-track");
  await expect(track).toHaveCSS("animation-play-state", "running");
  await page.getByRole("button", { name: "Stop the moving announcement" }).click();
  await page.mouse.move(400, 700);
  await expect(track).toHaveCSS("animation-play-state", "paused");
  await page.getByRole("button", { name: "Start the moving announcement" }).click();
  await page.mouse.move(400, 700);
  await expect(track).toHaveCSS("animation-play-state", "running");
});
