import { expect, test, type Browser, type Page } from "@playwright/test";
import pg from "pg";

// Checkout verification and incomplete orders, from the shopper's form to the database and the staff screens. Providers
// are scripts/mock-providers.mjs: phones 0199 F RRR SSS pick the FraudChecker (F) and Steadfast (SSS) answers.
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL || !process.env.E2E_DATA, "Needs the local stack");
test.describe.configure({ mode: "serial" });

const owner = "e2e-verify-owner@pasara.local";
const support = "e2e-verify-support@pasara.local";
const run = String(Date.now()).slice(-3);
const phoneFor = (steadfast: string, fraudchecker = "0") => `0199${fraudchecker}${run}${steadfast}`;

let db: pg.Client;
const one = async (sql: string, args: unknown[]) => (await db.query(sql, args)).rows[0];
const draftOf = (phone: string) =>
  db.query("select * from checkout_drafts where phone = $1", [phone]).then((r) => r.rows);
const ordersOf = (phone: string) => db.query("select * from orders where phone = $1", [phone]).then((r) => r.rows);

test.beforeAll(async () => {
  db = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await db.connect();
  await db.query("delete from public.rate_limits");
  for (const [email, role] of [
    [owner, "super_admin"],
    [support, "support_agent"],
  ])
    await db.query(
      `with u as (insert into auth.users (email) values ($1) on conflict (email) do update set email = excluded.email returning id)
       insert into public.staff_members (user_id, role_id) select u.id, r.id from u, public.roles r where r.key = $2
       on conflict (user_id) do update set role_id = excluded.role_id, active = true`,
      [email, role],
    );
});
test.afterAll(async () => {
  // The phone project runs at the same time and must not switch the rules off under the desktop tests.
  if (test.info().project.name === "desktop")
    await db.query(`update public.settings set value = '{"enabled": false}' where key = 'checkout.verification'`);
  await db.end();
});

async function signIn(page: Page, email: string) {
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Dashboard|Welcome/ })).toBeVisible();
}

type Rules = Partial<
  Record<"onLowRate" | "onNoHistory" | "onSteadfastUnavailable" | "onFraudCheckerUnavailable", "hold" | "allow">
>;

/** Saves the rules through the settings screen, like an administrator would. */
async function saveRules(page: Page, rules: Rules, timeout = 2) {
  // Turning the check on or off asks first.
  page.once("dialog", (d) => d.accept().catch(() => {}));
  await page.goto("/admin/settings?tab=fraud");
  const form = page.locator("form", { has: page.locator('[name="minSteadfastRate"]') });
  await form.locator('[name="enabled"]').check();
  await form.locator('[name="minSteadfastRate"]').fill("60");
  await form.locator('[name="timeoutSeconds"]').fill(String(timeout));
  for (const [k, v] of Object.entries(rules)) await form.locator(`[name="${k}"]`).selectOption(v);
  await form.getByRole("button", { name: "Save verification rules" }).click();
  await expect(form.getByRole("status")).toContainText("Saved");
}

/** A new shopper (own cookies) orders one phone case. Returns the page after submitting. */
async function checkout(browser: Browser, phone: string, clicks = 1) {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/product/sample-silicone-phone-case");
  await page.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await page.goto("/checkout");
  await page.locator("#co-name").fill("Verify Customer");
  await page.locator("#co-phone").fill(phone);
  await page.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  await page.locator("#co-address").fill("House 10, Road 5, Dhanmondi");
  const button = page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ });
  await expect(page.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();
  if (clicks === 1) await button.click();
  // Real rapid taps: several click events before React can disable the button.
  else await button.evaluate((b, n) => Array.from({ length: n }, () => (b as HTMLButtonElement).click()), clicks);
  return page;
}

const accepted = (page: Page) => expect(page.locator("[data-order-success]:visible")).toBeVisible({ timeout: 25_000 });
const received = (page: Page) =>
  expect(page.getByText(/আপনার অর্ডারের অনুরোধ গ্রহণ করা হয়েছে/)).toBeVisible({ timeout: 25_000 });

test("with verification off no provider is asked and the order is placed", async ({ browser, request, isMobile }) => {
  test.skip(isMobile, "The rules are the same on every screen size");
  const phone = phoneFor("300");
  await accepted(await checkout(browser, phone));
  const calls: { phone: string | null; path: string }[] = await (
    await request.get("http://localhost:4010/calls")
  ).json();
  expect(calls.filter((c) => c.phone === phone || c.path.includes(phone))).toHaveLength(0);
});

test("the rules decide: above, at and below the minimum, no history, failures and limits", async ({
  browser,
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The rules are the same on every screen size");
  test.setTimeout(240_000);
  await signIn(page, owner);
  await saveRules(page, {
    onLowRate: "hold",
    onNoHistory: "hold",
    onSteadfastUnavailable: "hold",
    onFraudCheckerUnavailable: "allow",
  });

  const cases: [string, "order" | "held", RegExp | null][] = [
    [phoneFor("100"), "order", null], // 80%
    [phoneFor("200"), "order", null], // exactly 60%
    [phoneFor("300", "4"), "held", /59/], // 59%
    [phoneFor("400"), "held", /history/i],
    [phoneFor("500"), "held", /Steadfast/],
    [phoneFor("700"), "held", /too long|unavailable/i], // never answers in time
    [phoneFor("429"), "held", /Steadfast/],
    [phoneFor("600"), "order", null], // ratio without counts
    [phoneFor("100", "1"), "order", null], // FraudChecker down
    [phoneFor("100", "2"), "order", null], // FraudChecker limit
    [phoneFor("100", "3"), "order", null], // FraudChecker sends almost nothing
  ];
  await Promise.all(
    cases.slice(0, 6).map(async ([phone, want]) => {
      const p = await checkout(browser, phone);
      await (want === "order" ? accepted(p) : received(p));
      await p.context().close();
    }),
  );
  await Promise.all(
    cases.slice(6).map(async ([phone, want]) => {
      const p = await checkout(browser, phone);
      await (want === "order" ? accepted(p) : received(p));
      await p.context().close();
    }),
  );
  for (const [phone, want, reason] of cases) {
    const orders = await ordersOf(phone);
    const drafts = await draftOf(phone);
    const held = drafts.filter((d) => d.status === "held");
    // Exactly one record: an order or a held submission, never both, and no second "open" entry from a late save.
    expect([phone, drafts.filter((d) => d.status === "open").length]).toEqual([phone, 0]);
    expect([phone, orders.length, held.length]).toEqual([phone, want === "order" ? 1 : 0, want === "held" ? 1 : 0]);
    if (reason) expect(held[0].hold_reason).toMatch(reason);
  }
  const v = await one(
    "select v.verification from order_verifications v join orders o on o.id = v.order_id where o.phone = $1",
    [phoneFor("600")],
  );
  expect(v.verification.steadfast).toMatchObject({
    state: "ok",
    ratePct: 72.5,
    basis: "provider_delivery_ratio",
    delivered: null,
    cancelled: null,
  });
  const down = await one(
    "select v.verification from order_verifications v join orders o on o.id = v.order_id where o.phone = $1",
    [phoneFor("100", "1")],
  );
  expect(down.verification).toMatchObject({
    steadfast: { state: "ok", ratePct: 80 },
    fraudchecker: { state: "unavailable" },
  });
});

test("rapid taps make one record, and shoppers never see scores", async ({ browser, isMobile }) => {
  test.skip(isMobile, "The rules are the same on every screen size");
  const low = phoneFor("300", "5");
  const good = phoneFor("100", "5");
  const [a, b] = await Promise.all([checkout(browser, low, 6), checkout(browser, good, 6)]);
  await Promise.all([received(a), accepted(b)]);
  expect((await draftOf(low)).filter((d) => d.status === "held")).toHaveLength(1);
  expect(await ordersOf(low)).toHaveLength(0);
  expect(await ordersOf(good)).toHaveLength(1);
  for (const p of [a, b]) {
    const html = await p.content();
    expect(html).not.toMatch(/Steadfast|FraudChecker|success rate|hold_reason|ratePct/i);
  }
  // The same shopper can't send a second one while the first waits for review.
  await a.goto("/product/sample-silicone-phone-case");
  await a.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
  await a.goto("/checkout");
  await a.locator("#co-name").fill("Verify Customer");
  await a.locator("#co-phone").fill(phoneFor("300", "6"));
  await a.getByRole("radio", { name: /ঢাকার ভিতরে/ }).check();
  await a.locator("#co-address").fill("House 10, Road 5, Dhanmondi");
  await expect(a.getByText(/ডেলিভারি চার্জ \(ঢাকা সিটির ভেতরে\)/)).toBeVisible();
  await a.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  // They see the same answer as the first time, never the reason.
  await received(a);
  expect(await ordersOf(phoneFor("300", "6"))).toHaveLength(0);
  expect(await draftOf(phoneFor("300", "6")).then((r) => r.filter((d) => d.status === "held"))).toHaveLength(0);
});

test("staff review: details, comment, recheck, one approval, reject and delete", async ({
  page,
  request,
  isMobile,
}) => {
  test.skip(isMobile, "Covered by the layout test");
  test.setTimeout(120_000);
  await signIn(page, owner);
  const phone = phoneFor("300", "4");
  const [d] = await draftOf(phone);
  await page.goto(`/admin/incomplete-orders/${d.id}`);
  const main = page.getByRole("main");
  await expect(main).toContainText("Verify Customer");
  await expect(main).toContainText("House 10, Road 5, Dhanmondi");
  await expect(main).toContainText("59%");
  await expect(main).toContainText("Calculated: delivered ÷ (delivered + cancelled)");
  await expect(main).toContainText("3 delivered / 1 cancelled / 4 total"); // Pathao, from FraudChecker, as returned
  await expect(main).toContainText("Not checked: Pathao has no documented");

  await page.getByLabel("Add a comment").fill("Called, address is right.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByText("Comment added.")).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: "Called, address is right." })).toBeVisible();

  await page.getByRole("button", { name: "Recheck history" }).click();
  await expect(page.getByText("Rechecked: it still needs your decision.")).toBeVisible();

  // Two staff windows approve at the same moment.
  const second = await page.context().newPage();
  await second.goto(`/admin/incomplete-orders/${d.id}`);
  const max = Number((await one("select max(number::bigint) as n from orders where number ~ '^[0-9]+$'", [])).n);
  await Promise.all(
    [page, second].map((p) => p.getByRole("button", { name: "Approve and create order" }).click({ noWaitAfter: true })),
  );
  await expect.poll(async () => (await ordersOf(phone)).length, { timeout: 15_000 }).toBe(1);
  await page.waitForTimeout(1500);
  const orders = await ordersOf(phone);
  expect(orders).toHaveLength(1);
  expect(Number(orders[0].number)).toBeGreaterThan(max);
  const shipments = await one("select count(*)::int as n from shipments where order_id = $1", [orders[0].id]);
  expect(shipments.n).toBe(0);
  const after = await one("select status, order_id, handled_by from checkout_drafts where id = $1", [d.id]);
  expect(after).toMatchObject({ status: "approved", order_id: orders[0].id });
  const audit = await one("select count(*)::int as n from audit_logs where record_id = $1::text", [d.id]);
  expect(audit.n).toBeGreaterThan(0);
  // The order page is about the order only: the check stays with the submission it belongs to.
  await page.goto(`/admin/orders/${orders[0].number}`);
  await expect(page.getByRole("heading", { name: "Customer information" })).toBeVisible();
  for (const gone of ["59%", "Checkout verification", "Delivery risk", "Customer history", "Payment", "Timeline"])
    await expect(page.getByRole("main")).not.toContainText(gone);
  const calls: { phone: string | null; method: string }[] = await (
    await request.get("http://localhost:4010/calls")
  ).json();
  expect(calls.filter((c) => c.method !== "GET" && c.phone === phone)).toHaveLength(0); // nothing was booked

  const [r] = await draftOf(phoneFor("400"));
  await page.goto(`/admin/incomplete-orders/${r.id}`);
  await page.getByRole("button", { name: "Reject", exact: true }).click();
  expect((await draftOf(phoneFor("400")))[0].status).toBe("held"); // nothing yet: it asks first
  await page.getByRole("button", { name: "Yes, reject" }).click();
  await expect.poll(async () => (await draftOf(phoneFor("400")))[0].status).toBe("rejected");
  expect(await ordersOf(phoneFor("400"))).toHaveLength(0);

  const deleted = phoneFor("500");
  await page.goto(`/admin/incomplete-orders?q=${deleted}`);
  page.once("dialog", (x) => x.accept().catch(() => {}));
  const row = page.locator("tr, li").filter({ hasText: deleted }).first();
  await row.getByRole("button", { name: /Delete/ }).click();
  const yes = page.getByRole("button", { name: /Yes, delete|Delete permanently/ });
  if (await yes.isVisible().catch(() => false)) await yes.click();
  await expect.poll(async () => (await draftOf(deleted)).length).toBe(0);
});

test("a price change after submitting needs the customer's agreement before approval", async ({ page, isMobile }) => {
  test.skip(isMobile, "Covered on desktop");
  await signIn(page, owner);
  const phone = phoneFor("700");
  const [d] = await draftOf(phone);
  await db.query("update checkout_drafts set expected_total = expected_total - 1000 where id = $1", [d.id]);
  await page.goto(`/admin/incomplete-orders/${d.id}`);
  await page.getByRole("button", { name: "Approve and create order" }).click();
  await expect(page.getByText(/The total is now/)).toBeVisible();
  expect(await ordersOf(phone)).toHaveLength(0);
  await page.getByRole("button", { name: /The customer agreed/ }).click();
  await expect.poll(async () => (await ordersOf(phone)).length).toBe(1);
});

test("staff without order rights see neither scores nor held submissions", async ({ page, isMobile }) => {
  test.skip(isMobile, "Covered on desktop");
  await signIn(page, support);
  const held = (await draftOf(phoneFor("429")))[0];
  await page.goto(`/admin/incomplete-orders/${held.id}`);
  await expect(page.getByRole("main")).not.toContainText("House 10, Road 5");
  await expect(page.getByRole("button", { name: "Approve and create order" })).toHaveCount(0);
});

test("order details are one column: customer, then address, with no sideways scrolling", async ({ page }) => {
  await signIn(page, owner);
  const { number } = await one("select number from orders order by placed_at desc limit 1", []);
  await page.goto(`/admin/orders/${number}`);
  const customer = page.getByRole("heading", { name: "Customer information" });
  const address = page.getByRole("heading", { name: "Delivery address" });
  await expect(customer).toBeVisible();
  const [c, a] = [(await customer.boundingBox())!, (await address.boundingBox())!];
  expect(a.y).toBeGreaterThan(c.y + c.height);
  expect(Math.abs(a.x - c.x)).toBeLessThan(2);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});
