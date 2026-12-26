import { expect, test } from "@playwright/test";
import { ensureStaff, newPhone, placeTestOrder, query, staffSignIn } from "./staff";

test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");

const account = (role: string) => `do-${test.info().project.name}-${role}@pasara.local`;
test.beforeAll(() => ensureStaff({ [account("orders")]: "order_manager", [account("support")]: "support_agent" }));

test("an order is deleted for good only after a clear yes, and never while a parcel is live", async ({
  page,
  isMobile,
}) => {
  await page.setViewportSize(isMobile ? { width: 390, height: 800 } : { width: 1366, height: 900 });
  const number = await placeTestOrder(newPhone());
  const left = async () => (await query("select id from public.orders where number = $1", [number])).length;
  await staffSignIn(page, account("orders"));
  await page.goto(`/admin/orders/${number}`);
  const open = page.getByRole("button", { name: "Delete permanently", exact: true });
  const question = page.getByRole("alertdialog", { name: `Delete order ${number} permanently` });
  const yes = question.getByRole("button", { name: "Yes, delete permanently" });

  await open.click();
  await expect(question).toContainText("can't be undone");
  await question.getByRole("button", { name: "Keep order" }).click();
  await expect(question).toBeHidden();
  expect(await left()).toBe(1);

  await query(
    `insert into public.shipments (order_id, courier, consignment_id, status)
     select id, 'pathao', 'E2E-' || number, 'Pending' from public.orders where number = $1`,
    [number],
  );
  await open.click();
  await yes.click();
  await expect(question.getByRole("alert")).toContainText("courier parcel");
  expect(await left()).toBe(1);

  await query("update public.shipments set status = 'cancelled' where consignment_id = 'E2E-' || $1", [number]);
  await yes.click();
  await page.waitForURL(/\/admin\/orders$/);
  await expect(page.getByText(`Order ${number} was deleted permanently.`)).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(number) })).toHaveCount(0);
  expect(await left()).toBe(0);
  await page.goto(`/admin/orders/${number}`);
  await expect(page.getByText(/not found/i).first()).toBeVisible();
  await expect(page.getByText("E2E Buyer")).toHaveCount(0);
});

test("a cancelled order can be deleted too, and staff who can't cancel don't see the button", async ({ page }) => {
  const number = await placeTestOrder(newPhone());
  await query("update public.orders set status = 'cancelled' where number = $1", [number]);
  await staffSignIn(page, account("support"));
  await page.goto(`/admin/orders/${number}`);
  await expect(page.getByRole("heading", { name: "Next step" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete permanently" })).toHaveCount(0);
  await page.context().clearCookies();
  await staffSignIn(page, account("orders"));
  await page.goto(`/admin/orders/${number}`);
  await page.getByRole("button", { name: "Delete permanently", exact: true }).click();
  await page.getByRole("button", { name: "Yes, delete permanently" }).click();
  await page.waitForURL(/\/admin\/orders$/);
});
