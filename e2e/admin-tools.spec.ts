import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";
import {
  confirm,
  ensureStaff,
  loseConnection,
  newPhone,
  NO_ANSWER,
  placeTestOrder,
  query,
  staffSignIn,
  VARIANT,
} from "./staff";

/** The tools of the admin, from the button to the database and back after a refresh. No real courier or Facebook. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");

const ROLES = {
  owner: "super_admin",
  orders: "order_manager",
  marketing: "marketing_manager",
  products: "product_manager",
};
const account = (role: string) => `at-${test.info().project.name}-${role}@pasara.local`;
const signIn = (page: Page, role: keyof typeof ROLES) => staffSignIn(page, account(role));
const unique = (word: string) => `${word}-${test.info().project.name}-${Date.now().toString(36)}`;

test.beforeAll(() => ensureStaff(Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [account(k), r]))));

/** A product of its own, so a changed price or stock can't disturb another test. */
async function product(name: string) {
  const [row] = await query(
    `with p as (insert into public.products (name, slug, status, category_id)
       values ($1, lower($1), 'active', (select id from public.categories where slug = 'sample-audio')) returning id),
     v as (insert into public.product_variants (product_id, sku, price, is_default)
       select id, upper($1), 10000, true from p returning id, product_id),
     i as (insert into public.inventory_levels (variant_id, on_hand) select id, 5 from v)
     select product_id as id, id as variant from v`,
    [name],
  );
  return row as { id: string; variant: string };
}

test("courier: a refused booking can be tried again, a double press books once, the status is read", async ({
  page,
  request,
}) => {
  const phone = newPhone("01981");
  const number = await placeTestOrder(phone);
  await query("update public.orders set status = 'confirmed' where number = $1", [number]);
  const shipments = () =>
    query(
      `select s.status, s.consignment_id is not null as booked, s.cod_amount = o.grand_total as all_to_collect, o.status as order
       from public.shipments s join public.orders o on o.id = s.order_id where o.number = $1 order by s.booked_at`,
      [number],
    );
  const bookings = async () =>
    ((await (await request.get("http://localhost:4010/calls")).json()) as { method: string; phone: string }[]).filter(
      (c) => c.method === "POST" && c.phone === phone,
    ).length;
  await signIn(page, "orders");
  await page.goto(`/admin/orders/${number}`);
  const box = page.locator("section").filter({ has: page.getByRole("heading", { name: "Shipment" }) });
  // Without keys on the server the button is off, with the reason beside it.
  await expect(box.getByRole("button", { name: "Book with Pathao" })).toBeDisabled();
  await expect(box.getByText(/Pathao isn.t set up on the server yet/)).toBeVisible();

  const back = await loseConnection(page);
  await box.getByRole("button", { name: "Book with Steadfast" }).click();
  await expect(box.getByText(NO_ANSWER)).toBeVisible();
  await back();
  expect(await shipments()).toEqual([]);

  await box.getByRole("button", { name: "Book with Steadfast" }).click();
  await expect(box.getByText(/address is not clear.+you can retry/)).toBeVisible();
  expect(await shipments()).toEqual([{ status: "failed", booked: false, all_to_collect: true, order: "confirmed" }]);

  await box.getByRole("button", { name: "Book with Steadfast" }).dblclick();
  await expect(page.getByText("Booked with Steadfast and marked as shipped.").first()).toBeVisible();
  await expect(box.getByRole("button", { name: /Book with/ })).toHaveCount(0);
  expect(await bookings()).toBe(2);
  expect((await shipments())[1]).toEqual({ status: "in_review", booked: true, all_to_collect: true, order: "shipped" });

  await box.getByRole("button", { name: "Check status" }).click();
  await expect(box.getByText("Courier status: pending")).toBeVisible();
  await page.reload();
  await expect(box.getByText(/steadfast, Pending, ID \d+/i)).toBeVisible();

  // The list of parcels finds it by the number as it is shown, and all open parcels can be read at once.
  await page.goto("/admin/suppliers?tab=couriers");
  await page.getByLabel("Search").fill(`#${number}`);
  await page.locator('select[name="courier"]').selectOption("steadfast");
  await page.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("region", { name: "Courier parcels" }).getByRole("row")).toHaveCount(2);
  await expect(page.getByRole("link", { name: "Track Order" })).toHaveAttribute("href", /steadfast\.com\.bd\/t\/TEST/);
  await page.goto("/admin/couriers");
  await page.getByRole("button", { name: "Sync pending orders" }).click();
  await expect(page.getByText(/^Checked \d+, \d+ changed/)).toBeVisible();
});

test("staff: someone with an account gets access, for an unknown address the form says why not", async ({
  page,
  browser,
}) => {
  const email = `${unique("new")}@pasara.local`;
  await query("insert into auth.users (email) values ($1)", [email]);
  await signIn(page, "owner");
  await page.goto("/admin/staff");
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add staff member" }) });
  // No mail service on this computer, so an invitation can't be sent, and the form must not claim that it was.
  await add.getByLabel("Email").fill(`unknown-${email}`);
  await add.getByRole("button", { name: "Add staff member" }).click();
  await expect(add.getByRole("alert")).toContainText("Couldn't send an invite");
  await expect(add.getByLabel("Email")).toHaveValue(`unknown-${email}`);
  await add.getByLabel("Email").fill(email);
  await add.getByLabel("Role").selectOption("order_manager");
  await add.getByRole("button", { name: "Add staff member" }).click();
  await expect(add.getByRole("status")).toHaveText(`${email} now has staff access.`);
  await expect(add.getByLabel("Email")).toHaveValue("");
  await expect(page.getByRole("row").filter({ hasText: email }).getByRole("combobox")).toHaveValue("order_manager");

  const colleague = await (await browser.newContext()).newPage();
  await staffSignIn(colleague, email);
  await colleague.goto("/admin/orders");
  await expect(colleague.getByRole("button", { name: "Apply" })).toBeVisible();
  await colleague.getByRole("button", { name: "Sign out" }).click();
  await colleague.waitForURL("**/admin/login");
  await colleague.goto("/admin/orders");
  await colleague.waitForURL(/\/admin\/login/);
  await colleague.context().close();
});

test("import and export: prices and stock reach the shop, and every wrong line is named", async ({ page }) => {
  const name = unique("import");
  const { id, variant } = await product(name);
  const sku = name.toUpperCase();
  const now = async () =>
    (
      await query(
        `select v.price::int, v.compare_at_price::int as old, l.on_hand from public.product_variants v
         join public.inventory_levels l on l.variant_id = v.id where v.id = $1`,
        [variant],
      )
    )[0];
  const exported = async () => {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("link", { name: "Products and stock" }).click(),
    ]);
    return (await readFile(await file.path(), "utf8")).split("\r\n").find((l) => l.startsWith(sku));
  };
  // The page holds the price twice, for a phone and for a computer.
  const price = (text: string) => page.locator("main").getByText(text).filter({ visible: true }).first();
  await page.goto(`/product/${name}`);
  await expect(price("৳100")).toBeVisible();
  await signIn(page, "products");
  await page.goto("/admin/import-export");
  expect(await exported()).toContain(`${sku},100,,5,0,${name}`);

  const box = page.getByLabel("Or paste CSV here");
  const send = page.getByRole("button", { name: "Import" });
  await box.fill(`sku,price\n${sku},cheap`);
  await send.click();
  await expect(page.locator("main").getByRole("alert")).toContainText("Line 2");
  await expect(box).toHaveValue(`sku,price\n${sku},cheap`);
  expect(await now()).toEqual({ price: 10000, old: null, on_hand: 5 });

  // Small letters are fine, and the line that can't be used doesn't stop the others.
  await box.fill(`sku,price,compare_at_price,stock\n${name},120,150,8\nNOT-THERE,10,,`);
  await send.click();
  await expect(page.locator("main").getByRole("alert")).toHaveText(
    "Updated 1 prices and 1 stock levels. Problems: Line 3: NOT-THERE not found",
  );
  expect(await now()).toEqual({ price: 12000, old: 15000, on_hand: 8 });
  await page.reload();
  await page.getByLabel("CSV file").setInputFiles({
    name: "prices.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(`sku,price,compare_at_price,stock\r\n${sku},125,0,\r\n`),
  });
  await send.click();
  await expect(page.locator("main").getByRole("status")).toHaveText("Updated 1 prices and 0 stock levels.");
  expect(await now()).toEqual({ price: 12500, old: null, on_hand: 8 });
  expect(await exported()).toContain(`${sku},125,,8,0,${name}`);
  await page.goto(`/product/${name}`);
  await expect(price("৳125")).toBeVisible();
  await query("delete from public.products where id = $1", [id]);
});

test("suppliers: added, changed, and an order a colleague closed can't be cancelled again", async ({ page }) => {
  const name = unique("Supplier");
  await signIn(page, "products");
  await page.goto("/admin/suppliers");
  const add = page.locator("form").filter({ has: page.getByRole("button", { name: "Add", exact: true }) });
  await add.getByLabel("Company name").fill(name);
  await add.getByLabel("Email").fill("sales@office");
  await add.getByRole("button", { name: "Add", exact: true }).click();
  await expect(add.getByRole("alert")).toHaveText("Enter a valid email");
  await expect(add.getByLabel("Company name")).toHaveValue(name);
  await add.getByLabel("Email").fill("sales@example.com");
  await add.getByRole("button", { name: "Add", exact: true }).dblclick();
  await expect(add.getByRole("status")).toHaveText("Supplier added.");
  const row = page.locator("li").filter({ hasText: name });
  await expect(row).toHaveCount(1);
  await row.getByText("Edit", { exact: true }).click();
  await row.getByLabel("Phone").fill("01700000009");
  await row.getByLabel("Active").uncheck();
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByRole("status")).toHaveText("Updated.");
  const [saved] = await query("select id, phone, email, is_active from public.suppliers where name = $1", [name]);
  expect(saved).toMatchObject({ phone: "01700000009", email: "sales@example.com", is_active: false });

  const orders = await query(
    "insert into public.purchase_orders (number, supplier_id, status) values ($1, $3, 'ordered'), ($2, $3, 'ordered') returning id",
    [`${name}-1`, `${name}-2`, saved.id],
  );
  const cancel = async () => {
    await page.getByRole("button", { name: "Cancel order" }).click();
    await confirm(page, "Yes, cancel it");
  };
  await page.goto(`/admin/suppliers/po/${orders[0].id}`);
  await page.getByRole("button", { name: "Cancel order" }).click();
  await confirm(page, "Keep it");
  await cancel();
  await expect(page.getByRole("button", { name: "Cancel order" })).toHaveCount(0);
  await page.goto(`/admin/suppliers/po/${orders[1].id}`);
  await expect(page.getByRole("button", { name: "Cancel order" })).toBeVisible();
  await query("update public.purchase_orders set status = 'received' where id = $1", [orders[1].id]);
  await cancel();
  await expect(page.getByText("This order was already received or cancelled. Reload the page.")).toBeVisible();
  const after = await query("select status from public.purchase_orders where supplier_id = $1 order by number", [
    saved.id,
  ]);
  expect(after.map((o) => o.status)).toEqual(["cancelled", "received"]);
  await query("delete from public.purchase_orders where supplier_id = $1", [saved.id]);
  await query("delete from public.suppliers where id = $1", [saved.id]);
});

test("campaigns: a wrong tag keeps the form, then it is saved, changed and found again", async ({ page }) => {
  const name = unique("Eid");
  const tag = name.toLowerCase();
  const campaign = async () =>
    (await query("select channel, budget::int from public.campaigns where utm_campaign = $1", [tag]))[0];
  await signIn(page, "marketing");
  await page.goto("/admin/campaigns");
  const add = page.locator("section").filter({ hasText: "New campaign" });
  await add.getByLabel("Name").fill(name);
  await add.getByLabel("utm_campaign").fill("eid offer");
  await add.getByLabel(/Budget/).fill("1500");
  await add.getByRole("button", { name: "Add" }).click();
  await expect(add.getByRole("alert")).toContainText("UTM may only use lowercase letters");
  await expect(add.getByLabel(/Budget/)).toHaveValue("1500");
  await add.getByLabel("utm_campaign").fill(tag);
  await add.getByRole("button", { name: "Add" }).click();
  await expect(add.getByRole("status")).toHaveText("Campaign added.");
  expect(await campaign()).toEqual({ channel: "facebook", budget: 150000 });
  await add.getByLabel("Name").fill("Again");
  await add.getByLabel("utm_campaign").fill(tag);
  await add.getByRole("button", { name: "Add" }).click();
  await expect(add.getByRole("alert")).toHaveText("This utm_campaign is already used.");

  const row = page.locator("li").filter({ hasText: name });
  await row.getByText("Edit", { exact: true }).click();
  await row.getByLabel("Channel").selectOption("google");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByRole("status")).toHaveText("Updated.");
  expect((await campaign()).channel).toBe("google");
  // Deleted by a colleague while this page was open: not "Updated".
  await query("delete from public.campaigns where utm_campaign = $1", [tag]);
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByRole("alert")).toHaveText("This campaign was deleted meanwhile. Reload the page.");
});

test("videos: made, sent to review, approved, and nothing claims to be on Facebook", async ({ page }) => {
  const title = unique("Video");
  const video = async () =>
    (await query("select status, video_url from public.video_projects where title = $1", [title]))[0];
  await signIn(page, "marketing");
  await page.goto("/admin/video-studio");
  const add = page.locator("form").filter({ hasText: "New video project" });
  await add.getByLabel("Title").fill(title);
  await add.getByRole("button", { name: "Create" }).dblclick();
  const card = page.locator("article").filter({ hasText: title });
  await expect(card).toHaveCount(1);
  await card.getByLabel(/Video file address/).fill("http://example.com/video.mp4");
  await card.getByRole("button", { name: "Save and send to review" }).click();
  await expect(card.getByRole("alert")).toHaveText("The video address must start with https://");
  await card.getByLabel(/Video file address/).fill("https://example.com/video.mp4");
  await card.getByRole("button", { name: "Save and send to review" }).click();
  await card.getByRole("button", { name: "Approve this video" }).click();
  await expect(card.getByRole("button", { name: "Publish to Facebook now" })).toBeVisible();
  expect(await video()).toEqual({ status: "approved", video_url: "https://example.com/video.mp4" });
  await card.getByRole("button", { name: "Publish to Facebook now" }).click();
  await expect(card.getByText(/Facebook is not connected yet/)).toBeVisible();
  await card.getByLabel(/Schedule/).fill("2030-01-01T10:00");
  await card.getByRole("button", { name: "Schedule on Facebook" }).click();
  await expect(card.getByText(/Facebook is not connected yet/).last()).toBeVisible();
  expect((await video()).status).toBe("approved");
  await card.getByRole("button", { name: "Remove approval" }).click();
  await expect(card.getByRole("button", { name: "Approve this video" })).toBeVisible();
  await page.reload();
  expect((await video()).status).toBe("ready_for_review");
  await query("delete from public.video_projects where title = $1", [title]);
});

test("incomplete orders: a note, reject and reopen, one order from a double press, delete", async ({ page }) => {
  const [first, second] = [newPhone(), newPhone()];
  await query(
    `insert into public.checkout_drafts (session_key, customer_name, phone, division, district, area, address_line, items)
     select gen_random_uuid(), 'Left Early', p, 'Dhaka', 'Dhaka', 'dhanmondi', 'House 4, Road 5', $2::jsonb from unnest($1::text[]) p`,
    [[first, second], JSON.stringify([{ variant_id: VARIANT, quantity: 1 }])],
  );
  const draft = async (phone: string) =>
    (await query("select status, staff_note from public.checkout_drafts where phone = $1", [phone]))[0];
  await signIn(page, "orders");
  await page.goto("/admin/incomplete-orders");
  const search = async (phone: string) => {
    await page.getByLabel("Search").fill(phone);
    await page.getByLabel("Status").selectOption("open");
    await page.getByRole("button", { name: "Go" }).click();
    await page.waitForURL((u) => u.searchParams.get("q") === phone);
  };
  await search(first);
  const rows = page.getByRole("region", { name: "Incomplete orders" }).locator("tbody tr");
  await expect(rows).toHaveCount(1);
  await rows.getByRole("link", { name: "Convert" }).click();

  await page.getByLabel("Staff note").fill("Will call at 4");
  await page.getByRole("button", { name: "Save note" }).click();
  await expect(page.getByText("Note saved.")).toBeVisible();
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByRole("button", { name: "Reopen" })).toBeVisible();
  expect(await draft(first)).toEqual({ status: "dismissed", staff_note: "Will call at 4" });
  await expect(page.getByRole("button", { name: "Create cash on delivery order" })).toBeDisabled();
  await page.getByRole("button", { name: "Reopen" }).click();
  await expect(page.getByRole("button", { name: "Reject" })).toBeVisible();

  await page.getByLabel("Address", { exact: true }).fill("House 4A, Road 5");
  const back = await loseConnection(page);
  await page.getByRole("button", { name: "Create cash on delivery order" }).click();
  await expect(page.getByText(NO_ANSWER)).toBeVisible();
  await expect(page.getByLabel("Address", { exact: true })).toHaveValue("House 4A, Road 5");
  await back();
  await page.getByRole("button", { name: "Create cash on delivery order" }).dblclick();
  await expect(page.getByText(/^Order \d+ created\.$/)).toBeVisible();
  const orders = await query("select number, address_line from public.orders where phone = $1", [first]);
  expect(orders).toHaveLength(1);
  expect(orders[0].address_line).toBe("House 4A, Road 5");
  expect((await draft(first)).status).toBe("recovered");
  await page.getByRole("link", { name: "View order" }).click();
  await page.waitForURL(`**/admin/orders/${orders[0].number}`);

  await page.goto("/admin/incomplete-orders");
  await search(second);
  await rows.getByRole("button", { name: "Delete" }).click();
  await rows.getByRole("button", { name: "No" }).click();
  expect(await draft(second)).toBeTruthy();
  await rows.getByRole("button", { name: "Delete" }).click();
  await rows.getByRole("button", { name: "Yes, delete" }).click();
  await expect(rows).toHaveCount(0);
  expect(await draft(second)).toBeUndefined();
});

test("search and filters: every list finds the right rows, keeps the choice and can be cleared", async ({ page }) => {
  test.setTimeout(60_000);
  const phone = newPhone();
  const number = await placeTestOrder(phone);
  const name = unique("filter");
  const { id } = await product(name);
  await signIn(page, "owner");
  const main = page.getByRole("main");
  const apply = () => main.getByRole("button", { name: /^(Apply|Go|Search)$/ }).click();

  await page.goto("/admin/orders");
  const order = main.getByRole("link", { name: `View order #${number}` });
  // The number as it is shown and without the sign, the phone the way people write it, and a day.
  for (const typed of [`#${number}`, number, `+88${phone.slice(0, 5)}-${phone.slice(5)}`]) {
    await main.getByLabel("Search").fill(typed);
    await apply();
    await page.waitForURL((u) => u.searchParams.get("q") === typed);
    await expect(order, typed).toBeVisible();
    await expect(main.getByLabel("Search")).toHaveValue(typed);
  }
  await expect(main.getByText("Total 1 order")).toBeVisible();
  await main.getByLabel("Payment").selectOption("cod");
  await main.getByLabel("To").fill("2020-01-01");
  await apply();
  await expect(main.getByText("No orders match these filters.")).toBeVisible();
  await main.getByRole("link", { name: "Clear" }).click();
  await expect(main.getByLabel("Search")).toHaveValue("");
  await expect(order).toBeVisible();

  await page.goto("/admin/products");
  const listed = main.getByRole("link", { name }).filter({ visible: true });
  await main.getByLabel("Search").fill(name);
  await main.getByLabel("Status").selectOption("active");
  const [audio] = await query("select id from public.categories where slug = 'sample-audio'");
  await main.getByLabel("Category").selectOption(audio.id);
  await apply();
  await expect(listed).toHaveCount(1);
  await main.getByLabel("Stock").selectOption("out");
  await apply();
  await expect(main.getByText("No products match these filters.").filter({ visible: true })).toBeVisible();
  await main.getByRole("link", { name: "Clear" }).click();
  await expect(main.getByLabel("Search")).toHaveValue("");
  await expect(main.getByLabel("Stock")).toHaveValue("");

  await page.goto("/admin/inventory");
  await main.getByLabel("Search inventory").fill(name);
  await main.getByLabel("Search inventory").press("Enter");
  await expect(main.getByRole("region", { name: "Stock" }).locator("tbody tr")).toHaveCount(1);

  await page.goto("/admin/customers");
  await main.getByLabel("Search").fill(phone);
  await main.getByLabel("Sort by").selectOption("spent");
  await apply();
  await expect(main.getByRole("region", { name: "Customers" }).locator("tbody tr")).toHaveCount(1);
  await expect(main.getByLabel("Sort by")).toHaveValue("spent");

  await page.goto("/admin/phone-history");
  await main.getByLabel("Phone number").fill("123");
  await apply();
  await expect(main.getByRole("alert")).toHaveText("Enter a valid 11-digit mobile number.");
  await main.getByLabel("Phone number").fill(phone);
  await apply();
  await expect(main.getByRole("heading", { name: phone })).toBeVisible();

  await page.goto("/admin/audit");
  await main.getByRole("link", { name: "Product", exact: true }).click();
  await expect(main.getByRole("link", { name: "Product", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(main.locator("li").filter({ hasText: name }).first()).toContainText("created");
  await query("delete from public.products where id = $1", [id]);
});
