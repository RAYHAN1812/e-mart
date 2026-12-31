import { expect, test, type Page } from "@playwright/test";
import { ensureStaff, newPhone, query, staffSignIn } from "./staff";

/** What a customer typed and left is kept as one incomplete order; only a saved order is a purchase. Local copy only. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DATA || !process.env.E2E_DB_URL, "Needs the local stack");
test.setTimeout(90_000);

const OWNER = "e2e-incomplete-owner@pasara.local";
const PRODUCT = "/product/sample-steel-water-bottle";
const drafts = (field: "phone" | "address_line" | "customer_name", value: string) =>
  query(
    `select id, status, customer_name, phone, address_line, district, order_id, items, subtotal::int subtotal,
       (quote->>'delivery_fee')::int fee, (quote->>'total')::int total
     from public.checkout_drafts where ${field} = $1`,
    [value],
  );
type Entry = { event?: string; source?: string; ecommerce?: Record<string, unknown> };
const purchases = (page: Page) =>
  page.evaluate(() =>
    ((window as unknown as { dataLayer?: Entry[] }).dataLayer ?? []).filter((e) => e.event === "purchase"),
  ) as Promise<Entry[]>;
async function openForm(page: Page) {
  await page.goto(PRODUCT);
  await page.getByRole("button", { name: "অর্ডার করুন", exact: true }).first().click();
  await expect(page.locator("#co-name")).toBeVisible();
}
const unique = () => Math.random().toString(36).slice(2, 10);

test("left unfinished: kept at once, still there after a refresh or a closed tab, one record, seen by staff", async ({
  page,
  context,
}) => {
  const phone = newPhone("019");
  await openForm(page);
  await page.locator("#co-name").fill("E2E Leaver");
  await page.locator("#co-phone").fill(phone);
  await page.locator("#co-address").fill("House 3, Road 4, Khulna");
  // Leaves straight away, before the usual pause after typing.
  await page.goto("about:blank");
  await expect.poll(async () => (await drafts("phone", phone)).length).toBe(1);
  const [first] = await drafts("phone", phone);
  expect(first).toMatchObject({
    status: "open",
    customer_name: "E2E Leaver",
    address_line: "House 3, Road 4, Khulna",
    order_id: null,
  });
  expect(first.items).toHaveLength(1);
  expect(first.total).toBe(first.subtotal + first.fee);

  // The same person comes back in a new tab: nothing has to be typed again, and changes go to the same record.
  await page.close();
  const back = await context.newPage();
  await openForm(back);
  await expect(back.locator("#co-name")).toHaveValue("E2E Leaver");
  await expect(back.locator("#co-phone")).toHaveValue(phone);
  await expect(back.locator("#co-address")).toHaveValue("House 3, Road 4, Khulna");
  await back.locator("#co-address").fill("House 5, Road 4, Khulna");
  await back.reload();
  await expect.poll(async () => (await drafts("phone", phone))[0]?.address_line).toBe("House 5, Road 4, Khulna");
  const after = await drafts("phone", phone);
  expect(after).toHaveLength(1);
  expect(after[0].id).toBe(first.id);
  expect(await purchases(back)).toEqual([]);
  expect(await query("select 1 from public.orders where phone = $1", [phone])).toEqual([]);
  expect(await query("select 1 from public.customers where phone = $1", [phone])).toEqual([]);

  // Staff see the product, amounts and how far the customer got. Visitors see none of it.
  await ensureStaff({ [OWNER]: "super_admin" });
  const staff = await context.browser()!.newContext();
  const admin = await staff.newPage();
  await staffSignIn(admin, OWNER);
  await admin.goto(`/admin/incomplete-orders?status=open&q=${phone}`);
  const row = admin.getByRole("row", { name: /E2E Leaver/ });
  await expect(row).toContainText(phone);
  await expect(row).toContainText("House 5, Road 4, Khulna");
  await expect(row).toContainText("Sample steel water bottle");
  await expect(row).toContainText(`৳${(after[0].total / 100).toLocaleString("en-IN")}`);
  await expect(row).toContainText(after[0].fee ? "incl. delivery" : "free delivery");
  await expect(row).toContainText("4 of 4 details given");
  await row.getByRole("link", { name: "E2E Leaver" }).click();
  await expect(admin.getByRole("heading", { name: "What the customer filled in" })).toBeVisible();
  await expect(admin.getByText("Only the order button wasn’t pressed.")).toBeVisible();
  if (process.env.E2E_SHOTS)
    await admin.screenshot({ path: `${process.env.E2E_SHOTS}/incomplete-detail.png`, fullPage: true });
  await staff.close();
  await back.goto(`/admin/incomplete-orders/${first.id}`);
  await expect(back.getByText("House 5, Road 4, Khulna")).toHaveCount(0);
});

test("only an address, or only part of a number, is kept too, and staff see what is missing", async ({
  page,
  context,
}) => {
  const address = `Road ${unique()}, Bogura`;
  await openForm(page);
  await page.waitForTimeout(1_800); // opening the form alone saves nothing
  await page.locator("#co-address").fill(address);
  await expect.poll(async () => (await drafts("address_line", address)).length).toBe(1);
  await page.locator("#co-phone").fill("0171");
  await page.goto("about:blank");
  await expect.poll(async () => (await drafts("address_line", address))[0]?.phone).toBe("0171");
  const [d] = await drafts("address_line", address);
  expect(await drafts("address_line", address)).toHaveLength(1);

  await ensureStaff({ [OWNER]: "super_admin" });
  const staff = await context.browser()!.newContext();
  const admin = await staff.newPage();
  await staffSignIn(admin, OWNER);
  await admin.goto("/admin/incomplete-orders?status=open");
  const row = admin.getByRole("row").filter({ hasText: address });
  await expect(row).toContainText("2 of 4 details given");
  await expect(row).toContainText("Missing: name, complete mobile number");
  if (process.env.E2E_SHOTS) await admin.screenshot({ path: `${process.env.E2E_SHOTS}/incomplete-list.png` });
  await admin.goto(`/admin/incomplete-orders/${d.id}`);
  await expect(admin.getByText("Missing: name, complete mobile number.")).toBeVisible();
  await expect(admin.getByText("Not given")).toHaveCount(1);
  await staff.close();
  await query("delete from public.checkout_drafts where id = $1", [d.id]);
});

test("completed: the record is closed and exactly one purchase, equal to the saved order, is sent", async ({
  page,
}) => {
  const phone = newPhone("016");
  await openForm(page);
  await page.locator("#co-name").fill("E2E Buyer");
  await page.locator("#co-phone").fill(phone);
  await page.locator("#co-address").fill("House 3, Road 4, Khulna");
  await page.getByRole("button", { name: "পরিমাণ বাড়ান" }).click();
  await expect.poll(async () => (await drafts("phone", phone))[0]?.items?.[0]?.quantity).toBe(2);
  await expect(page.locator("form [aria-busy=true]")).toHaveCount(0);
  expect(await purchases(page)).toEqual([]);

  // The first press fails on the way: no order, no purchase. The second one goes through.
  let cut = true;
  await page.route("**/checkout**", async (r) => {
    if (cut && r.request().method() === "POST") return r.abort();
    return r.fallback();
  });
  const confirm = page.getByRole("button", { name: /^অর্ডার নিশ্চিত করুন/ });
  await confirm.click();
  await expect(page.getByText(/ইন্টারনেট সংযোগে সমস্যা হয়েছে/).first()).toBeVisible();
  expect(await purchases(page)).toEqual([]);
  cut = false;
  await confirm.dblclick();
  await expect(page.locator("[data-order-success]:visible")).toBeVisible({ timeout: 20_000 });

  const rows = await query(
    `select o.id, o.number, o.subtotal::int subtotal, o.discount_total::int discount, o.tax_total::int tax,
       o.delivery_fee::int fee, o.grand_total::int total, i.product_name, i.variant_title, i.unit_price::int price,
       i.quantity, i.line_total::int line, p.public_id::int item, c.name category, b.name brand
     from public.orders o join public.order_items i on i.order_id = o.id join public.products p on p.id = i.product_id
       join public.categories c on c.id = p.category_id left join public.brands b on b.id = p.brand_id
     where o.phone = $1`,
    [phone],
  );
  expect(rows).toHaveLength(1);
  const o = rows[0];
  expect(o.total).toBe(o.subtotal - o.discount + o.fee + o.tax);
  await expect.poll(async () => (await purchases(page)).length).toBe(1);
  const sent = await purchases(page);
  expect(sent).toHaveLength(1);
  // GTM adds its own bookkeeping field to entries it has read; everything else must match to the letter.
  const { event, event_id, event_time, source, ecommerce, user_data, ...rest } = sent[0] as Entry &
    Record<string, unknown>;
  expect(Object.keys(rest).filter((k) => !k.startsWith("gtm."))).toEqual([]);
  expect(user_data).toEqual({
    first_name: "E2E",
    last_name: "Buyer",
    phone: `+88${phone}`,
    country: "bd",
    address: expect.stringContaining("Road 4"),
  });
  expect(event_time).toBeGreaterThan(1_700_000_000);
  expect({ event, event_id, source, ecommerce }).toEqual({
    event: "purchase",
    event_id: `order_${o.number}`,
    source: "store",
    ecommerce: {
      currency: "BDT",
      value: o.subtotal / 100,
      transaction_id: Number(o.number),
      shipping: o.fee / 100,
      tax: 0,
      items: [
        {
          item_id: o.item,
          item_name: o.product_name,
          item_variant: o.variant_title || "Default",
          item_category: o.category,
          ...(o.brand ? { item_brand: o.brand } : {}),
          index: 0,
          price: o.price / 100,
          quantity: 2,
          discount: 0,
        },
      ],
      content_type: "product",
      content_ids: [String(o.item)],
      contents: [{ id: String(o.item), quantity: 2, item_price: o.price / 100 }],
      num_items: 2,
      content_name: o.product_name,
      content_category: o.category,
    },
  });
  console.log(`purchase sent: ${JSON.stringify(sent[0])}\nsaved order:   ${JSON.stringify(o)}`);
  // The customer stands in the purchase alone.
  const layer = await page.evaluate(() =>
    JSON.stringify(
      (window as unknown as { dataLayer: { event?: string }[] }).dataLayer.filter((e) => e.event !== "purchase"),
    ),
  );
  for (const secret of [phone, "E2E Buyer", "Road 4", "Khulna"]) expect(layer).not.toContain(secret);

  const closed = await drafts("phone", phone);
  expect(closed.map((d) => [d.status, d.order_id])).toEqual([["converted", o.id]]);

  // Opening the order's own page, refreshing it, and coming back to the shop never count it again.
  await page.goto((await page.getByRole("link", { name: "আমার অর্ডার দেখুন" }).getAttribute("href"))!);
  await expect(page.getByText(/অর্ডার নম্বর/).first()).toBeVisible();
  await page.waitForTimeout(1_000);
  expect(await purchases(page)).toEqual([]);
  await page.reload();
  await expect(page.getByText(/অর্ডার নম্বর/).first()).toBeVisible();
  await page.waitForTimeout(1_000);
  expect(await purchases(page)).toEqual([]);
  // The next order starts with an empty form, and the finished one isn't saved as incomplete again.
  await openForm(page);
  await expect(page.locator("#co-name")).toHaveValue("");
  expect(await drafts("phone", phone)).toHaveLength(1);
});

test("a second order from the same browser: the usual incomplete-order message, no reason, kept for staff", async ({
  page,
}) => {
  const phone = newPhone("018");
  const send = async (name: string) => {
    await openForm(page);
    await page.locator("#co-name").fill(name);
    await page.locator("#co-phone").fill(phone);
    await page.locator("#co-address").fill("House 7, Road 8, Dhanmondi");
    await page.getByRole("button", { name: /অর্ডার নিশ্চিত করুন/ }).click();
  };
  await send("E2E First");
  await expect(page).toHaveURL(/\/order-success\//, { timeout: 20_000 });
  const orders = () => query("select id, status, grand_total::int total from public.orders where phone = $1", [phone]);
  const first = await orders();
  expect(first).toHaveLength(1);

  await send("E2E Second");
  const main = page.locator("main");
  await expect(main.getByText(/আপনার অর্ডারের অনুরোধ গ্রহণ করা হয়েছে/)).toBeVisible({ timeout: 20_000 });
  await expect(main.getByText(/আপনার অর্ডারের অনুরোধ গ্রহণ করা হয়েছে/)).toBeInViewport();
  await expect(page.locator("#co-name")).toHaveCount(0);
  await expect(main.getByRole("alert")).toHaveCount(0);
  // The product page the shopper came from stays in the document, hidden.
  await expect(
    main.locator('a[href^="tel:"], a[href*="wa.me"], a[href*="whatsapp"]').filter({ visible: true }),
  ).toHaveCount(0);
  await expect(main.getByRole("status").filter({ visible: true })).not.toContainText(
    /ইতিমধ্যে|ডিভাইস|২৪ ঘণ্টা|WhatsApp|হোয়াটসঅ্যাপ/,
  );
  expect(await purchases(page)).toEqual([]);

  // The first order is as it was, no second one exists, and staff find what was sent.
  expect(await orders()).toEqual(first);
  await expect
    .poll(async () => (await drafts("customer_name", "E2E Second")).filter((d) => d.phone === phone))
    .toMatchObject([{ status: "open", order_id: null, address_line: "House 7, Road 8, Dhanmondi" }]);
});
