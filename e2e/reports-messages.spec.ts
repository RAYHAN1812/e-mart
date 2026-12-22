import { expect, test, type Page } from "@playwright/test";
import { ensureStaff, placeTestOrder, query, staffSignIn } from "./staff";

/** Admin → Reports with its downloads, and the messages staff send a customer from the order page. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });

const owner = "e2e-reports-owner@pasara.local";
const support = "e2e-reports-support@pasara.local";
test.beforeAll(() => ensureStaff({ [owner]: "super_admin", [support]: "support_agent" }));

const noSideScroll = (page: Page) =>
  expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);

test("reports show exact figures for a chosen period, and download them", async ({ page, isMobile }) => {
  // A quiet month long ago that only this test uses, one per screen size because both run at the same time.
  const month = isMobile ? "2026-02" : "2026-01";
  const total = async (n: string) =>
    Number((await query("select grand_total from public.orders where number = $1", [n]))[0].grand_total);
  const [delivered, cancelled, waiting] = [
    await placeTestOrder("01990888101"),
    await placeTestOrder("01990888102"),
    await placeTestOrder("01990888103"),
  ];
  await query("update public.orders set placed_at = $1 where number = any($2)", [
    `${month}-15T06:00:00Z`,
    [delivered, cancelled, waiting],
  ]);
  await query(
    "update public.orders set status = 'delivered', delivered_at = placed_at + interval '2 days' where number = $1",
    [delivered],
  );
  await query("update public.orders set status = 'cancelled' where number = $1", [cancelled]);
  const taka = async (...n: string[]) =>
    `৳${((await Promise.all(n.map(total))).reduce((a, b) => a + b, 0) / 100).toLocaleString("en-US")}`;

  await staffSignIn(page, owner);
  await page.goto("/admin/reports");
  await page.getByLabel("From").fill(`${month}-01`);
  await page.getByLabel("To", { exact: true }).fill(`${month}-28`);
  await page.getByRole("button", { name: "Show" }).first().click();
  await expect(page).toHaveURL(new RegExp(`from=${month}-01`));
  const main = page.getByRole("region", { name: "Main figures" });
  const card = (label: string) => main.locator("div", { has: page.getByText(label, { exact: true }) }).last();
  await expect(card("Orders placed")).toContainText("3");
  await expect(card("Sales")).toContainText(await taka(delivered, waiting));
  await expect(card("Revenue")).toContainText(await taka(delivered));
  await noSideScroll(page);

  // The same figures as a file: one row with the three orders of that day.
  const file = await page.request.get(`/admin/export/reports?what=days&from=${month}-01&to=${month}-28`);
  expect(file.headers()["content-disposition"]).toContain("attachment");
  const row = (await file.text()).split(/\r?\n/).find((l) => l.includes(`${month}-15`));
  expect(row).toContain("3");
  // A backwards or impossible period doesn't break the page.
  await page.goto("/admin/reports?from=2026-13-45&to=banana");
  await expect(page.getByRole("region", { name: "Main figures" })).toBeVisible();
});

test("the order list is only for staff with both rights, and every download is written down", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The same on every screen size");
  const number = await placeTestOrder("01990888203");
  await staffSignIn(page, support);
  expect((await page.request.get("/admin/export/orders")).status()).toBe(403);
  expect((await page.request.get("/admin/export/reports?what=days")).status()).toBe(403);
  await expect(
    page.getByRole("navigation", { name: "Admin" }).first().getByRole("link", { name: "Orders", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Reports" })).toHaveCount(0);

  await staffSignIn(page, owner);
  const logged = async () =>
    Number(
      (
        await query(
          "select count(*) n from public.audit_logs l join auth.users u on u.id = l.actor_id where l.table_name = 'order_export' and u.email = $1",
          [owner],
        )
      )[0].n,
    );
  const before = await logged();
  const file = await page.request.get("/admin/export/orders");
  expect(file.status()).toBe(200);
  expect(file.headers()["cache-control"]).toContain("no-store");
  expect(await file.text()).toContain(number);
  expect(await logged()).toBe(before + 1);
});

test("a customer gets each order message once", async ({ page, context, isMobile }) => {
  const phone = isMobile ? "01990888202" : "01990888201";
  await query("delete from public.orders where phone = $1", [phone]);
  const number = await placeTestOrder(phone);
  // WhatsApp itself is never contacted: the page it would open is answered here.
  const opened: URL[] = [];
  await context.route("https://wa.me/**", (r) => {
    opened.push(new URL(r.request().url()));
    return r.fulfill({ contentType: "text/html", body: "WhatsApp" });
  });
  await staffSignIn(page, owner);
  await page.goto(`/admin/orders/${number}`);
  const card = page.locator("section", { has: page.getByRole("heading", { name: "Message to the customer" }) });
  await expect(card.getByText(/আপনার অর্ডার #\d+ আমরা পেয়েছি/)).toBeVisible();
  await noSideScroll(page);

  // A colleague has the same order open.
  const colleague = await context.newPage();
  await colleague.goto(`/admin/orders/${number}`);
  const theirs = colleague.locator("section", {
    has: colleague.getByRole("heading", { name: "Message to the customer" }),
  });
  await expect(theirs.getByRole("button", { name: "Open in WhatsApp" })).toBeVisible();

  await page.bringToFront();
  await card.getByRole("button", { name: "Open in WhatsApp" }).click();
  await expect(card.getByText(/Sent with WhatsApp/)).toBeVisible();
  await expect.poll(() => opened.length).toBe(1);
  expect(opened[0].pathname).toBe(`/88${phone}`);
  expect(opened[0].searchParams.get("text")).toContain(`#${number}`);
  expect(opened[0].searchParams.get("text")).toContain(`/track-order?order=${number}`);

  // The colleague's page is out of date, and the shop still refuses to message the customer twice.
  await theirs.getByRole("button", { name: "Open in WhatsApp" }).click();
  await expect(theirs.getByText("Someone already sent this message.")).toBeVisible();
  await expect(theirs.getByText(/Sent with WhatsApp/)).toBeVisible();
  expect(opened).toHaveLength(1);
  await colleague.close();

  // Sending again is possible, but only on purpose. Pressing the wrong button can be put right.
  await card.getByRole("button", { name: "Send again" }).click();
  await expect(card.getByText("The customer already got this message.")).toBeVisible();
  await card.getByRole("button", { name: "Don't send" }).click();
  await card.getByRole("button", { name: "It wasn't sent" }).click();
  await expect(card.getByRole("button", { name: "Open in WhatsApp" })).toBeVisible();
  await expect(card.getByText(/Sent with WhatsApp/)).toHaveCount(0);

  // The next status has its own message; the first one is no longer offered.
  await card.getByRole("button", { name: "Open in WhatsApp" }).click();
  await expect(card.getByText(/Sent with WhatsApp/)).toBeVisible();
  await page.getByRole("button", { name: "Confirm order" }).click();
  await expect(card.getByText(/নিশ্চিত করা হয়েছে/)).toBeVisible();
  await expect(card.getByText(/^Order received, WhatsApp/)).toBeVisible();
  const rows = await query(
    `select n.status, n.recipient, n.channel from public.notifications n join public.orders o on o.id = n.related_id
      where o.number = $1 order by n.created_at`,
    [number],
  );
  expect(rows).toEqual([
    { status: "cancelled", recipient: phone, channel: "whatsapp" },
    { status: "sent", recipient: phone, channel: "whatsapp" },
  ]);
});

test("support agents see what was sent but can't send", async ({ page, isMobile }) => {
  test.skip(isMobile, "The same on every screen size");
  const number = await placeTestOrder("01990888203");
  await staffSignIn(page, support);
  await page.goto(`/admin/orders/${number}`);
  await expect(page.getByText("Order received: not sent yet. An order manager can send it.")).toBeVisible();
  await expect(page.getByRole("button", { name: /WhatsApp|SMS/ })).toHaveCount(0);
});
