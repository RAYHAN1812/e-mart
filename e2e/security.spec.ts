import { expect, test, type Page } from "@playwright/test";
import { ensureStaff, query, staffSignIn } from "./staff";

/** Picture uploads, the sign-in session and the limits against misuse, as a browser meets them. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });
test.beforeEach(({}, info) => test.skip(info.project.name !== "desktop", "Same code on every screen size"));

// Its first letters are its own, because the sign-in log keeps only those and other tests sign in at the same time.
const OWNER = "zz-security-owner@pasara.local";
const SHOPPER = "e2e-security-shopper@pasara.local";
const AUTH = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";

test.beforeAll(async () => {
  await ensureStaff({ [OWNER]: "super_admin" });
  await query("insert into auth.users (email) values ($1) on conflict (email) do nothing", [SHOPPER]);
});

const PLACE = "GPS 23.8103N 90.4125E";
/** A photo as a phone takes it: several megapixels, over 2 MB, with the camera's hidden data in front. */
async function phonePhoto(page: Page) {
  const base64 = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [3000, 2000];
    const pen = canvas.getContext("2d")!;
    const noise = pen.createImageData(3000, 2000);
    for (let i = 0; i < noise.data.length; i++) noise.data[i] = i % 4 === 3 ? 255 : Math.random() * 255;
    pen.putImageData(noise, 0, 0);
    return canvas.toDataURL("image/jpeg", 0.8).split(",")[1];
  });
  const jpeg = Buffer.from(base64, "base64");
  const hidden = Buffer.from(`Exif\0\0${PLACE}`);
  const head = Buffer.from([0xff, 0xe1, 0, hidden.length + 2]);
  return Buffer.concat([jpeg.subarray(0, 2), head, hidden, jpeg.subarray(2)]);
}

test("a large phone photo uploads, smaller and without its hidden data", async ({ page }) => {
  test.setTimeout(60_000);
  await staffSignIn(page, OWNER);
  await page.goto("/admin/products/new");
  const photo = await phonePhoto(page);
  expect(photo.length).toBeGreaterThan(2 * 1024 * 1024);
  const file = page.locator('input[type="file"]').first();
  const pictures = page.locator('img[src*="product-media"]');
  await file.setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(pictures).toHaveCount(1, { timeout: 20_000 });
  await expect(page.getByText("Upload image")).toBeVisible();
  const src = await pictures.first().getAttribute("src");
  const original = decodeURIComponent(src!.match(/url=([^&]+)/)?.[1] ?? src!);
  const stored = await (await page.request.get(original)).body();
  expect(stored.length).toBeLessThan(4 * 1024 * 1024);
  expect(stored.includes(PLACE)).toBe(false);
  const width = await page.evaluate(async (url) => {
    const img = new Image();
    img.src = url;
    await img.decode();
    return img.naturalWidth;
  }, original);
  expect(width).toBe(2400);

  // A file that isn't a picture, and a lost connection, both end with a message instead of a stuck button.
  await file.setInputFiles({ name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("<script>alert(1)</script>") });
  await expect(page.getByText("Use a JPG, PNG, WebP or AVIF image.")).toBeVisible();
  await page.route("**/admin/products/new", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await file.setInputFiles({ name: "photo.jpg", mimeType: "image/jpeg", buffer: photo });
  await expect(page.getByText("The picture couldn't be sent. Check your connection and try again.")).toBeVisible();
  await expect(page.getByText("Upload image")).toBeVisible();
});

test("page scripts can't read the sign-in session, and an email link still signs in", async ({ page, context }) => {
  const res = await page.request.post(`${AUTH}/auth/v1/token?grant_type=password`, {
    data: { email: SHOPPER, password: process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password" },
  });
  const { access_token, refresh_token } = await res.json();
  await page.goto(`/auth/confirm?next=/account/profile#access_token=${access_token}&refresh_token=${refresh_token}`);
  await page.waitForURL((url) => url.pathname === "/account/profile");
  const session = (await context.cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(session.length).toBeGreaterThan(0);
  expect(session.every((c) => c.httpOnly && c.sameSite === "Lax")).toBe(true);
  expect(await page.evaluate(() => document.cookie)).not.toContain("sb-");

  await context.clearCookies();
  await page.goto(`/auth/confirm?next=/account/profile#access_token=${access_token}x&refresh_token=wrong`);
  await page.waitForURL((url) => url.pathname === "/account/login" && url.searchParams.get("error") === "link");
});

test("staff sign-ins are recorded without the full address", async ({ page }) => {
  const noted = () => query("select 1 from public.audit_logs where new_data->>'name' = 'zz…@pasara.local'");
  await query("delete from public.audit_logs where new_data->>'name' = 'zz…@pasara.local'");
  await query("delete from public.rate_limits");
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(OWNER);
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Email or password is incorrect.")).toBeVisible();
  await staffSignIn(page, OWNER);
  await expect.poll(async () => (await noted()).length).toBe(2);
  await page.goto("/admin/settings?tab=security");
  await expect(page.getByText("zz…@pasara.local: wrong email or password")).toBeVisible();
  await expect(page.getByText(`${OWNER}: `)).toHaveCount(0);
  await page.getByRole("link", { name: "See all sign-ins" }).click();
  await expect(page.getByText("zz…@pasara.local signed in")).toBeVisible();
});

test("guessing order numbers for a phone number is stopped", async ({ page }) => {
  await query("delete from public.rate_limits");
  await page.goto("/track-order");
  const form = page.locator("main form").filter({ visible: true });
  const look = async (number: string) => {
    await form.locator('[name="number"]').fill(number);
    await form.locator('[name="phone"]').fill("01712345678");
    await form.getByRole("button").click();
  };
  await look("99999");
  await expect(page.getByText(/No order matches/)).toBeVisible();
  await query("update public.rate_limits set hits = 20 where key = 'track-phone:01712345678'");
  await look("99998");
  await expect(page.getByText(/Too many attempts/)).toBeVisible();
});

test("a program that fills in every field is not subscribed", async ({ page }) => {
  const email = "e2e-security-bot@example.com";
  await query("delete from public.newsletter_subscribers where email = $1", [email]);
  await page.goto("/");
  const form = page.locator("form", { has: page.locator("#newsletter-email") });
  await form.locator("#newsletter-email").fill(email);
  await form.getByRole("checkbox").check();
  await form.locator('[name="subject"]').evaluate((el: HTMLInputElement) => (el.value = "buy now"));
  await form.getByRole("button", { name: "Subscribe" }).click();
  await expect(page.getByText(/Subscribed/)).toBeVisible();
  expect(await query("select 1 from public.newsletter_subscribers where email = $1", [email])).toHaveLength(0);
});

test("oversized requests and floods from one network are refused", async ({ request }) => {
  const big = "x".repeat(300 * 1024);
  expect((await request.post("/api/track", { data: big })).status()).toBe(413);
  expect((await request.post("/checkout", { data: big })).status()).toBe(413);
  const from = (ip: string) => request.get("/api/search/suggest?q=watch", { headers: { "x-forwarded-for": ip } });
  const flood = await Promise.all(Array.from({ length: 220 }, () => from("103.4.146.10")));
  expect(flood.filter((r) => r.status() === 200).length).toBeGreaterThanOrEqual(150);
  expect(flood.some((r) => r.status() === 429)).toBe(true);
  expect((await from("103.4.146.11")).status()).toBe(200);
});
