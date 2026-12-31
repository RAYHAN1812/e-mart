import { expect, test, type Page } from "@playwright/test";
import pg from "pg";
import { ensureStaff, placeTestOrder, query, staffSignIn } from "./staff";

// Needs the local stack (its /auth/v1 stand-in signs in any account with LOCAL_DEV_PASSWORD)
// and E2E_DB_URL to create staff accounts. Set E2E_AUTH=1 to run.
test.skip(
  !process.env.E2E_AUTH || !process.env.E2E_DB_URL,
  "Needs the local auth stand-in (E2E_AUTH=1) and E2E_DB_URL",
);
test.describe.configure({ mode: "serial" });

const password = process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password";
const owner = "e2e-owner@pasara.local";
const support = "e2e-support@pasara.local";

test.beforeAll(() => ensureStaff({ [owner]: "super_admin", [support]: "support_agent" }));

async function signIn(page: Page, email: string) {
  await staffSignIn(page, email);
  await expect(page.getByRole("heading", { level: 1, name: /Dashboard|Welcome/ })).toBeVisible();
}

test("a shopper account can't use the admin", async ({ page }) => {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  await c.query("insert into auth.users (email) values ('e2e-shopper@pasara.local') on conflict do nothing");
  await c.end();
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("e2e-shopper@pasara.local");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("This account is not a staff account.")).toBeVisible();
});

test("owner sees the dashboard and moves an order forward", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  const number = await placeTestOrder("01990777101");
  await signIn(page, owner);
  await expect(page.getByText("Orders to handle")).toBeVisible();
  await page.goto("/admin/orders?status=pending");
  await page.getByRole("link", { name: `View order #${number}` }).click();
  await expect(page.getByRole("heading", { level: 1, name: new RegExp(number) })).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByRole("button", { name: "Start processing" })).toBeVisible();
  // Taken off the order page at the owner's request.
  for (const gone of [
    "Order history",
    "Order edit history",
    "Order comments",
    "Message to the customer",
    "Returns & refunds",
  ])
    await expect(page.locator("main").getByRole("heading", { name: gone })).toHaveCount(0);
});

test("opening an order loads the delivery history by itself, once per number", async ({ page, request, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  const phone = `01990${String(Date.now()).slice(-6)}`.replace(/\d{3}$/, "000");
  const number = await placeTestOrder(phone);
  const lookups = async () => {
    const calls: { phone: string | null; path: string; method: string }[] = await (
      await request.get("http://localhost:4010/calls")
    ).json();
    return calls.filter((c) => c.phone === phone || c.path.includes(phone));
  };
  await signIn(page, owner);
  for (let visit = 0; visit < 2; visit++) {
    await page.goto(`/admin/orders/${number}`);
    await expect(page.getByRole("heading", { name: "Delivery risk" })).toBeVisible();
    await expect(page.getByRole("region", { name: /shipment history$/ })).toContainText("Orders: 1");
    await expect(page.getByRole("region", { name: "Steadfast customer history" })).toContainText("Last checked");
    await expect(page.getByRole("region", { name: "FraudChecker risk analysis" })).toContainText("Last checked");
  }
  // The second visit used the saved answers, and nothing was booked.
  const made = await lookups();
  expect(made).toHaveLength(2);
  expect(made.every((c) => c.method === "GET")).toBe(true);
  // Staff who can't act on orders don't get it.
  await page.context().clearCookies();
  await signIn(page, support);
  await page.goto(`/admin/orders/${number}`);
  await expect(page.getByRole("heading", { name: "Customer information" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Delivery risk" })).toHaveCount(0);
});

test("order buttons work at once while a courier lookup is still loading", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  // The mock provider answers a number ending in 700 only after 15 seconds.
  const number = await placeTestOrder("01990999700");
  await signIn(page, owner);
  await page.goto(`/admin/orders/${number}`);
  const loading = page.getByRole("status", { name: "Loading Steadfast history" });
  await expect(loading).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(page.getByRole("button", { name: "Start processing" })).toBeVisible({ timeout: 4000 });
  await expect(loading).toBeVisible();
});

test("owner edits an order, totals follow, and the change is written down", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await page.goto("/admin/orders");
  const row = page.getByRole("row").nth(1);
  const number = (await row.getByRole("cell").first().textContent())!.trim();
  await row.getByRole("link", { name: `View order ${number}` }).click();
  await page.getByRole("button", { name: "Edit", exact: true }).click();
  const address = `E2E edited address ${Date.now()}`;
  await page.getByLabel("Full address").fill(address);
  await page.getByLabel("Delivery charge").fill("123");
  const qty = page.getByRole("textbox", { name: /^Quantity of / }).first();
  await qty.fill(String(Number(await qty.inputValue()) + 1));
  await page.getByRole("button", { name: "Save changes" }).click();
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByText("Order updated.")).toBeVisible();
  await expect(page.getByText(address).first()).toBeVisible();
  const [note] = await query(
    "select n.body from public.order_notes n join public.orders o on o.id = n.order_id where o.number = $1 order by n.created_at desc limit 1",
    [number.replace("#", "")],
  );
  expect(note.body).toContain("Order edited.");
});

test("owner creates a draft product, with the next SKU written in, and changes its extra text", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, owner);
  await page.goto("/admin/products/new");
  const name = `E2E test lamp ${Date.now()}`;
  await page
    .getByLabel(/^Product name/)
    .first()
    .fill(name);
  await page.getByLabel("Category *").selectOption({ label: "  Sample Decor" });
  // The empty form stays in the document, hidden, once the product's own page is open.
  const field = page.getByLabel("SKU *", { exact: true }).filter({ visible: true });
  const sku = await field.inputValue();
  expect(sku).toMatch(/^[A-Z]+-?\d+$/);
  // A colleague takes the number while this form is open: the product gets the next one.
  const letters = sku.replace(/\d+$/, "");
  await query(
    `insert into public.product_variants (product_id, sku, title, price, is_active)
     select id, $1, 'E2E taken', 100, false from public.products where slug = 'sample-table-lamp'`,
    [sku],
  );
  for (const gone of ["Short description", "Opening stock", "Track stock", "Low stock alert at", "Brand"])
    await expect(page.getByLabel(gone, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("radio", { name: /Quantity-based/ })).toHaveCount(0);
  await page.getByLabel("Price (৳) *", { exact: true }).fill("999");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}/);
  await expect(field).toHaveValue(`${letters}${Number(sku.slice(letters.length)) + 1}`);

  await page
    .getByLabel(/^Additional information/)
    .filter({ visible: true })
    .fill("E2E extra words");
  await page
    .getByLabel(/^Highlight badge/)
    .filter({ visible: true })
    .fill("E2E badge");
  await field.fill(`E2E-${Date.now()}`);
  await page.getByRole("button", { name: "Save changes" }).filter({ visible: true }).click();
  await expect(page.getByText("Saved successfully.").filter({ visible: true }).first()).toBeVisible();
  const [v] = await query(
    `select v.sku, v.options, i.track_inventory from public.product_variants v join public.products p on p.id = v.product_id
     join public.inventory_levels i on i.variant_id = v.id where p.name = $1`,
    [name],
  );
  expect(v).toEqual({
    sku: await field.inputValue(),
    options: { _note: "E2E extra words", _badge: "E2E badge" },
    track_inventory: true,
  });
  await query("delete from public.product_variants where title = 'E2E taken' and sku = $1", [sku]);
  await page.goto(`/admin/products?q=${encodeURIComponent(name)}`);
  await expect(page.getByRole("link", { name }).first()).toBeVisible();
});

test("stock is set on the product page, for each package, and the shop follows", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  test.setTimeout(120_000);
  const at = Date.now();
  const slug = `e2e-stock-${at}`;
  const levels = () =>
    query(
      `select l.on_hand, l.reserved, v.price from public.product_variants v join public.inventory_levels l on l.variant_id = v.id
       join public.products p on p.id = v.product_id where p.slug = $1 order by v.position`,
      [slug],
    );
  const moves = () =>
    query(
      `select m.reason::text, m.on_hand_change n from public.stock_movements m join public.product_variants v on v.id = m.variant_id
       join public.products p on p.id = v.product_id where p.slug = $1 order by m.id`,
      [slug],
    );
  const shown = (name: RegExp | string) => page.getByLabel(name).filter({ visible: true });
  const save = page.getByRole("button", { name: "Save changes" }).filter({ visible: true });
  const saved = page.getByText("Saved successfully.").filter({ visible: true }).first();
  await signIn(page, owner);
  await page.goto("/admin/products/new");
  await shown(/^Product name/)
    .first()
    .fill(`E2E stock ${at}`);
  await shown(/^Web address/).fill(slug);
  await shown("Category *").selectOption({ label: "  Sample Decor" });
  await page.getByLabel("Status", { exact: true }).selectOption("active");
  await page.getByRole("radio", { name: /Package-based/ }).click();
  await page.getByPlaceholder("ফ্যামিলি প্যাক").fill("One");
  await shown(/^Package price/).fill("100");
  await expect(shown(/^Stock/)).toHaveValue("");
  await expect(page.getByText("until you set a number.").filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: /^Add package/ }).click();
  await page.getByPlaceholder("ফ্যামিলি প্যাক").nth(1).fill("Two");
  await shown(/^Package price/)
    .nth(1)
    .fill("180");
  await shown(/^Stock/)
    .nth(1)
    .fill("7");
  await page.getByRole("button", { name: "Create product" }).click();
  await expect(page).toHaveURL(/\/admin\/products\/[0-9a-f-]{36}/);
  expect(await levels()).toMatchObject([{ on_hand: 0 }, { on_hand: 7 }]);
  await expect(shown(/^Stock/).first()).toHaveValue("0");

  // Without any stock the shop says so, and right after a new count it sells again.
  await shown(/^Stock/)
    .nth(1)
    .fill("0");
  await save.click();
  await expect(saved).toBeVisible();
  const shop = await page.context().newPage();
  const card = shop.getByRole("article").filter({ hasText: `E2E stock ${at}` });
  await shop.goto(`/search?q=${slug.replaceAll("-", "+")}`);
  await expect(card).toContainText("Out of stock");
  await shown(/^Stock/)
    .first()
    .fill("25");
  await save.click();
  await expect(saved).toBeVisible();
  await expect.poll(levels).toMatchObject([{ on_hand: 25 }, { on_hand: 0 }]);
  await shop.reload();
  await expect(card).toBeVisible();
  await expect(card).not.toContainText("Out of stock");
  await shop.close();

  // Another change leaves the count alone.
  const before = await moves();
  expect(before).toEqual([
    { reason: "initial", n: 7 },
    { reason: "adjustment", n: -7 },
    { reason: "adjustment", n: 25 },
  ]);
  await shown(/^Package price/)
    .first()
    .fill("110");
  await save.click();
  await expect.poll(async () => (await levels())[0]).toMatchObject({ on_hand: 25, price: "11000" });
  expect(await moves()).toEqual(before);

  // Sold while the page was open, or fewer than open orders hold: refused, and nothing else is saved either.
  const set = (onHand: number, reserved: number) =>
    query(
      `update public.inventory_levels l set on_hand = $2, reserved = $3 from public.product_variants v
       join public.products p on p.id = v.product_id where l.variant_id = v.id and v.is_default and p.slug = $1`,
      [slug, onHand, reserved],
    );
  await set(24, 0);
  await shown(/^Stock/)
    .first()
    .fill("30");
  await shown(/^Package price/)
    .first()
    .fill("120");
  await save.click();
  await expect(
    page
      .getByText(/changed to 24 while this page was open/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  expect((await levels())[0]).toMatchObject({ on_hand: 24, price: "11000" });
  await set(24, 4);
  await page.reload();
  await expect(page.getByText("4 held for open orders, 20 can be sold.").filter({ visible: true })).toBeVisible();
  await shown(/^Stock/)
    .first()
    .fill("3");
  await save.click();
  await expect(
    page
      .getByText(/open orders hold 4 of/)
      .filter({ visible: true })
      .first(),
  ).toBeVisible();
  expect((await levels())[0]).toMatchObject({ on_hand: 24, reserved: 4 });
  await query("delete from public.products where slug = $1", [slug]);
});

test("a price and a delivery charge typed by hand reach the product page, the checkout and the order", async ({
  page,
  browser,
  isMobile,
}) => {
  test.skip(isMobile, "Admin is tested on desktop");
  test.setTimeout(120_000);
  const slug = "sample-table-lamp";
  const [old] = await query(
    `select p.id, p.delivery_fee_inside i, p.delivery_fee_outside o, p.extra_delivery_fee extra, v.id variant, v.price, v.compare_at_price was
     from products p join product_variants v on v.product_id = p.id where p.slug = $1`,
    [slug],
  );
  await query("update inventory_levels set on_hand = reserved + 20 where variant_id = $1", [old.variant]);
  await signIn(page, owner);
  const save = async () => {
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByRole("button", { name: "Save changes" })).toBeEnabled();
    await expect(page.getByText("Saved successfully.").first()).toBeVisible();
  };
  /** What a new customer sees and pays, and what the order, its page and the admin then say. */
  const buy = async (price: string, was: string, zone: RegExp, fee: number, total: number) => {
    const context = await browser.newContext();
    const shop = await context.newPage();
    await shop.goto(`/product/${slug}`);
    await expect(
      shop.locator("main").getByText(price, { exact: true }).filter({ visible: true }).first(),
    ).toBeVisible();
    await expect(shop.locator("main").getByText(was, { exact: true }).filter({ visible: true }).first()).toBeVisible();
    await shop.getByRole("button", { name: "কার্টে যোগ করুন" }).first().click();
    await shop.goto("/checkout");
    const phone = `016${String(Date.now()).slice(-8)}`;
    await shop.locator("#co-name").fill("E2E Price");
    await shop.locator("#co-phone").fill(phone);
    await shop.getByRole("radio", { name: zone }).check();
    await shop.locator("#co-address").fill("House 10, Road 5, Dhanmondi");
    const amount = `৳${total.toLocaleString("en-IN")}`;
    await expect(
      shop.locator("main").getByText(amount, { exact: true }).filter({ visible: true }).first(),
    ).toBeVisible();
    await shop.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
    await expect(shop.locator("[data-order-success]:visible")).toBeVisible({ timeout: 20_000 });
    await expect(shop.getByText(amount).filter({ visible: true }).first()).toBeVisible();
    const [order] = await query(
      "select number, delivery_fee::int fee, grand_total::int total from orders where phone = $1",
      [phone],
    );
    expect(order).toMatchObject({ fee: fee * 100, total: total * 100 });
    await shop.goto(`/track-order?order=${order.number}`);
    await shop.getByLabel("Mobile number").fill(phone);
    await shop.getByRole("button", { name: "Track your order" }).click();
    await expect(shop.getByText(amount).filter({ visible: true }).first()).toBeVisible();
    await context.close();
    const staff = await page.context().newPage();
    await staff.goto(`/admin/orders/${order.number}`);
    await expect(
      staff.locator("main").getByText(amount, { exact: true }).filter({ visible: true }).first(),
    ).toBeVisible();
    await staff.close();
  };
  try {
    await page.goto(`/admin/products/${old.id}`);
    await page.getByLabel("Price (৳) *", { exact: true }).fill("1234");
    await page.getByLabel(/^Regular price/).fill("1500");
    await page.getByLabel(/^Inside Dhaka/).fill("55");
    await page.getByLabel(/^Outside Dhaka/).fill("125");
    await page.getByLabel(/^Extra heavy-item charge/).fill("0");
    await save();
    await page.reload();
    await expect(page.getByLabel("Price (৳) *", { exact: true })).toHaveValue("1234");
    await expect(page.getByLabel(/^Outside Dhaka/)).toHaveValue("125");
    await buy("৳1,234", "৳1,500", /ঢাকার ভিতরে/, 55, 1289);
    await buy("৳1,234", "৳1,500", /ঢাকার বাইরে/, 125, 1359);

    await page.getByLabel("Price (৳) *", { exact: true }).fill("1100");
    await page.getByLabel(/^Enable delivery charges/).uncheck();
    await save();
    await buy("৳1,100", "৳1,500", /ঢাকার বাইরে/, 0, 1100);
  } finally {
    await query(
      "update products set delivery_fee_inside = $2, delivery_fee_outside = $3, extra_delivery_fee = $4 where id = $1",
      [old.id, old.i, old.o, old.extra],
    );
    await query("update product_variants set price = $2, compare_at_price = $3 where id = $1", [
      old.variant,
      old.price,
      old.was,
    ]);
  }
});

test("support agents only see what their role allows", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  await signIn(page, support);
  const nav = page.getByRole("navigation", { name: "Admin" }).first();
  await expect(nav.getByRole("link", { name: "Orders", exact: true })).toBeVisible();
  await expect(nav.getByRole("link", { name: "Settings" })).toHaveCount(0);
  await expect(nav.getByRole("link", { name: "Staff" })).toHaveCount(0);
  await page.goto("/admin/settings");
  await expect(page.getByText(/have access/).first()).toBeVisible();
  await page.goto("/admin/orders");
  await page
    .getByRole("row")
    .nth(1)
    .getByRole("link", { name: /^View order / })
    .click();
  await expect(page.getByText("Ask an order manager to change its status.")).toBeVisible();
});

test("a purchase order adds stock when it is received", async ({ page, isMobile }) => {
  test.skip(isMobile, "Admin is tested on desktop");
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  // A product no other test orders or restocks: they run at the same time.
  const sku = "SMP-ELECTRIC-K-DEFAULT";
  const before = async () =>
    (
      await c.query(
        "select l.on_hand from public.inventory_levels l join public.product_variants v on v.id = l.variant_id where v.sku = $1",
        [sku],
      )
    ).rows[0].on_hand as number;
  const start = await before();
  await signIn(page, owner);
  await page.goto("/admin/suppliers");
  const supplier = `E2E supplier ${Date.now()}`;
  const sf = page
    .locator("form")
    .filter({ has: page.locator("[name=contact_name]") })
    .first();
  await sf.locator("[name=name]").fill(supplier);
  await sf.getByRole("button", { name: "Add" }).click();
  await expect(sf.getByRole("status")).toHaveText("Supplier added.");
  await page.reload();
  const po = page.locator("form").filter({ has: page.locator("[name=lines]") });
  await po.locator("[name=supplier_id]").selectOption({ label: supplier });
  await po.locator("[name=lines]").fill(`${sku}, 4, 150`);
  await po.getByRole("button", { name: "Create order" }).click();
  await expect(page.getByRole("heading", { name: /^PO-/ })).toBeVisible();
  await page.getByRole("button", { name: "Receive goods" }).click();
  await page.getByRole("button", { name: "Yes, add to stock" }).click();
  await expect.poll(before).toBe(start + 4);
  await c.end();
});
