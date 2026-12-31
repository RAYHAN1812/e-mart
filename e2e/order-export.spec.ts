import { expect, test } from "@playwright/test";
import { ensureStaff, placeTestOrder, query, staffSignIn } from "./staff";

/** The download of the order list. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");
test.describe.configure({ mode: "serial" });

const owner = "e2e-reports-owner@pasara.local";
const support = "e2e-reports-support@pasara.local";
test.beforeAll(() => ensureStaff({ [owner]: "super_admin", [support]: "support_agent" }));

test("the order list is only for staff with both rights, and every download is written down", async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, "The same on every screen size");
  const number = await placeTestOrder("01990888203");
  await staffSignIn(page, support);
  expect((await page.request.get("/admin/export/orders")).status()).toBe(403);
  // The Reports page and its files are gone.
  expect((await page.request.get("/admin/export/reports?what=days")).status()).toBe(404);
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
