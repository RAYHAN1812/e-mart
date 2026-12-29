import { expect, test, type Page } from "@playwright/test";
import {
  confirm,
  ensureStaff,
  loseConnection,
  newPhone as phone,
  NO_ANSWER,
  placeTestOrder,
  query,
  staffSignIn,
} from "./staff";

/** Every kind of button in the admin: it does its job, says how it ended, and nothing is lost when it doesn't work. */
test.skip(!process.env.E2E_AUTH || !process.env.E2E_DB_URL, "Needs the local stack with staff accounts");

const ROLES = {
  owner: "super_admin",
  orders: "order_manager",
  support: "support_agent",
  marketing: "marketing_manager",
  products: "product_manager",
};
const account = (role: string, project: string) => `ab-${project}-${role}@pasara.local`;
const signIn = (page: Page, role: keyof typeof ROLES) => staffSignIn(page, account(role, test.info().project.name));

test.beforeAll(({}, info) =>
  ensureStaff(Object.fromEntries(Object.entries(ROLES).map(([k, r]) => [account(k, info.project.name), r]))),
);

const PAGES = [
  "/admin",
  "/admin/orders",
  "/admin/incomplete-orders",
  "/admin/phone-history",
  "/admin/refunds",
  "/admin/customers",
  "/admin/products",
  "/admin/products/new",
  "/admin/categories",
  "/admin/brands",
  "/admin/inventory",
  "/admin/suppliers",
  "/admin/couriers",
  "/admin/coupons",
  "/admin/campaigns",
  "/admin/landing-pages",
  "/admin/landing-pages/new",
  "/admin/video-studio",
  "/admin/reviews",
  "/admin/content",
  "/admin/reports",
  "/admin/analytics",
  "/admin/import-export",
  "/admin/staff",
  "/admin/audit",
  "/admin/settings",
];

/**
 * What a page is still waiting for, read in the browser. A quiet network doesn't say that: it can come before the
 * buttons work, or never. React marks a part that is still to come with a "$?" or "$~" comment, and marks each element
 * once it has taken it over. Only from then on can be seen what a button does.
 */
function notReady() {
  const waiting: string[] = [];
  const notes = document.createTreeWalker(document.body, NodeFilter.SHOW_COMMENT);
  while (notes.nextNode())
    if (["$?", "$~"].includes(notes.currentNode.nodeValue ?? "")) waiting.push("a part of the page");
  if (document.querySelector('[hidden][id^="S:"]')) waiting.push("a part that is not in its place yet");
  for (const e of document.querySelectorAll<HTMLElement>("main h1, main button, main [role=button]"))
    if (e.checkVisibility() && !Object.keys(e).some((k) => k.startsWith("__reactProps$")))
      waiting.push(e.getAttribute("aria-label") || e.textContent || e.tagName);
  return waiting;
}

test("every admin page: buttons have a name, are inside a form or do something, and fit the screen", async ({
  page,
  isMobile,
}) => {
  test.setTimeout(120_000);
  await page.setViewportSize(isMobile ? { width: 390, height: 800 } : { width: 1366, height: 900 });
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`${new URL(page.url()).pathname}: ${e.message}`));
  await signIn(page, "owner");
  for (const path of PAGES) {
    const answer = await page.goto(path);
    expect(answer!.status(), path).toBe(200);
    await expect(page.getByRole("heading", { level: 1 }).first(), path).toBeVisible();
    await expect.poll(() => page.evaluate(notReady), { message: `${path} is ready`, timeout: 20_000 }).toEqual([]);
    const found = await page.evaluate(() => {
      const bad: string[] = [];
      for (const b of document.querySelectorAll<HTMLElement>("main button, main [role=button]")) {
        if (!b.checkVisibility()) continue;
        const name =
          b.getAttribute("aria-label") || b.getAttribute("aria-labelledby") || b.textContent?.trim() || b.title;
        if (!name) bad.push(`no name: ${b.outerHTML.slice(0, 120)}`);
        // React keeps what a button does in a property of the element.
        const key = Object.keys(b).find((k) => k.startsWith("__reactProps$"));
        const props = key ? (b as unknown as Record<string, Record<string, unknown>>)[key]! : {};
        const acts = Object.keys(props).some((k) => /^on[A-Z]/.test(k)) || "formAction" in props;
        if (!acts && !((b as HTMLButtonElement).type === "submit" && b.closest("form")))
          bad.push(`does nothing: ${name}`);
      }
      const wide = document.documentElement.scrollWidth - document.documentElement.clientWidth;
      if (wide > 0) bad.push(`${wide}px too wide`);
      return bad;
    });
    problems.push(...found.map((f) => `${path}: ${f}`));
  }
  expect(problems).toEqual([]);
});

test("order: a note survives a lost connection, is saved once, and can be changed and deleted", async ({ page }) => {
  const number = await placeTestOrder(phone());
  const count = async (body: string) =>
    (await query("select 1 from public.order_notes where body = $1", [body])).length;
  await signIn(page, "orders");
  await page.goto(`/admin/orders/${number}`);
  const note = page.getByLabel("Internal note");
  await note.fill(`Note for ${number}`);
  const back = await loseConnection(page);
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByText(NO_ANSWER)).toBeVisible();
  await expect(note).toHaveValue(`Note for ${number}`);
  await back();
  await page.getByRole("button", { name: "Add note" }).dblclick();
  await expect(page.locator("li").getByText(`Note for ${number}`)).toBeVisible();
  await expect(note).toHaveValue("");
  await expect(page.getByText(NO_ANSWER)).toHaveCount(0);
  expect(await count(`Note for ${number}`)).toBe(1);

  const row = page.locator("li").filter({ hasText: `Note for ${number}` });
  await row.getByRole("button", { name: "Edit" }).click();
  await page.getByLabel("Edit comment").fill(`Changed for ${number}`);
  await page.getByRole("button", { name: "Save comment" }).click();
  const changed = page.locator("li").filter({ hasText: `Changed for ${number}` });
  await expect(changed).toBeVisible();
  await changed.getByRole("button", { name: "Delete" }).click();
  await confirm(page, "Cancel");
  await expect(changed).toBeVisible();
  await changed.getByRole("button", { name: "Delete" }).click();
  await confirm(page, "Delete");
  await expect(changed).toHaveCount(0);
  await page.reload();
  await expect(page.getByLabel("Internal note")).toBeVisible();
  await expect(changed).toHaveCount(0);
});

test("order: status buttons move it once, editing keeps what was typed, cancelling needs a reason", async ({
  page,
}) => {
  const number = await placeTestOrder(phone());
  const order = async () =>
    (await query("select status, address_line from public.orders where number = $1", [number]))[0];
  await signIn(page, "orders");
  await page.goto(`/admin/orders/${number}`);

  await page.getByRole("button", { name: "Edit", exact: true }).first().click();
  await page.getByLabel("Full address").fill("House 9, Road 9");
  await page.getByRole("button", { name: "Save changes" }).click();
  const back = await loseConnection(page);
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByText(NO_ANSWER)).toBeVisible();
  await expect(page.getByLabel("Full address")).toHaveValue("House 9, Road 9");
  expect((await order()).address_line).toBe("House 1, Road 2");
  await back();
  await page.getByRole("button", { name: "Confirm and save" }).click();
  await expect(page.getByText("Order updated.")).toBeVisible();
  expect((await order()).address_line).toBe("House 9, Road 9");

  await page.getByRole("button", { name: "Confirm order" }).dblclick();
  await expect(page.getByRole("button", { name: "Start processing" })).toBeVisible();
  expect((await order()).status).toBe("confirmed");

  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Keep order" }).click();
  await page.getByRole("button", { name: "Cancel order" }).click();
  await page.getByRole("button", { name: "Cancel order" }).click();
  expect((await order()).status).toBe("confirmed");
  await page.getByLabel("Reason for cancelling").fill("Asked to cancel");
  await page.getByRole("button", { name: "Cancel order" }).click();
  await expect(page.getByRole("button", { name: "Mark refunded" })).toBeVisible();
  expect((await order()).status).toBe("cancelled");
});

test("customer: blocking asks first, stops new orders, and can be taken back", async ({ page }) => {
  const number = phone();
  await placeTestOrder(number);
  const [{ id }] = await query("select id from public.customers where phone like '%' || $1", [number.slice(1)]);
  const blocked = async () =>
    (await query("select is_blocked from public.customers where id = $1", [id]))[0].is_blocked;
  await signIn(page, "support");
  await page.goto(`/admin/customers/${id}`);
  await page.getByRole("button", { name: "Block customer" }).click();
  await confirm(page, "Cancel");
  expect(await blocked()).toBe(false);
  await page.getByRole("button", { name: "Block customer" }).click();
  await confirm(page, "Block");
  await expect(page.getByText("Blocked: this customer")).toBeVisible();
  expect(await blocked()).toBe(true);
  await expect(placeTestOrder(number)).rejects.toThrow();
  await page.getByRole("button", { name: "Unblock customer" }).click();
  await expect(page.getByRole("button", { name: "Block customer", exact: true })).toBeVisible();
  expect(await blocked()).toBe(false);

  await page.getByLabel("Note", { exact: true }).fill(`Called ${number}`);
  await page.getByLabel("Type").selectOption("support");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.locator("li").getByText(`Called ${number}`)).toBeVisible();
});

test("staff: roles and access change with an answer, and lost rights stop an open page", async ({ page }) => {
  const project = test.info().project.name;
  const email = account("colleague", project);
  await ensureStaff({ [email]: "support_agent" });
  const now = async () =>
    (
      await query(
        `select r.key, s.active from public.staff_members s join public.roles r on r.id = s.role_id
         join auth.users u on u.id = s.user_id where u.email = $1`,
        [email],
      )
    )[0];
  await signIn(page, "owner");
  await page.goto("/admin/staff");
  const row = page.getByRole("row").filter({ hasText: email });
  await row.getByRole("combobox").selectOption("product_manager");
  const back = await loseConnection(page);
  await row.getByRole("button", { name: "Change" }).click();
  await expect(row.getByText(NO_ANSWER)).toBeVisible();
  await expect(row.getByRole("combobox")).toHaveValue("product_manager");
  await back();
  await row.getByRole("button", { name: "Change" }).click();
  await expect.poll(now).toEqual({ key: "product_manager", active: true });
  await row.getByRole("button", { name: "Remove access" }).click();
  await confirm(page, "Remove access");
  await expect(row.getByRole("button", { name: "Restore access" })).toBeVisible();
  expect((await now()).active).toBe(false);
  await row.getByRole("button", { name: "Restore access" }).click();
  await expect(row.getByRole("button", { name: "Remove access" })).toBeVisible();
  await page.reload();
  await expect(row.getByRole("combobox")).toHaveValue("product_manager");
  // Nobody changes their own role.
  await expect(
    page
      .getByRole("row")
      .filter({ hasText: account("owner", project) })
      .getByRole("combobox"),
  ).toHaveCount(0);

  // The page is still open when the rights are taken away.
  await ensureStaff({ [account("owner", project)]: "support_agent" });
  try {
    await row.getByRole("combobox").selectOption("order_manager");
    await row.getByRole("button", { name: "Change" }).click();
    await expect(page.getByText(/have access/).first()).toBeVisible();
    expect((await now()).key).toBe("product_manager");
  } finally {
    await ensureStaff({ [account("owner", project)]: "super_admin" });
  }
});

test("reviews: publishing, an answer and rejecting reach the shop's data", async ({ page }) => {
  const title = `Review ${test.info().project.name} ${Date.now()}`;
  const [{ id }] = await query(
    `with u as (insert into auth.users (email) values ($1) returning id)
     insert into public.reviews (product_id, user_id, rating, title, body)
     select p.id, u.id, 5, $2, 'Good' from u, (select id from public.products where status = 'active' limit 1) p returning id`,
    [`${Date.now()}-${test.info().project.name}-reviewer@pasara.local`, title],
  );
  const review = async () => (await query("select status, reply from public.reviews where id = $1", [id]))[0];
  await signIn(page, "products");
  await page.goto("/admin/reviews");
  const item = page.locator("li").filter({ hasText: title });
  await item.getByLabel("Public reply").fill("Thank you!");
  const back = await loseConnection(page);
  await item.getByRole("button", { name: "Publish" }).click();
  await expect(item.getByText(NO_ANSWER)).toBeVisible();
  await expect(item.getByLabel("Public reply")).toHaveValue("Thank you!");
  await back();
  await item.getByRole("button", { name: "Publish" }).click();
  await expect(item).toHaveCount(0);
  await expect(page.getByText("The review is shown in the shop.")).toBeVisible();
  expect(await review()).toEqual({ status: "approved", reply: "Thank you!" });
  await page.goto("/admin/reviews?status=approved");
  await item.getByRole("button", { name: "Reject" }).click();
  await expect(item).toHaveCount(0);
  expect((await review()).status).toBe("rejected");
  await query("delete from public.reviews where id = $1", [id]);
});

test("coupons: a mistake keeps the form, then it is saved, changed and switched off", async ({ page }) => {
  const code = `AB${test.info().project.name.toUpperCase()}${Date.now()}`.slice(0, 30);
  const coupon = async () => (await query("select value, is_active from public.coupons where code = $1", [code]))[0];
  await signIn(page, "marketing");
  await page.goto("/admin/coupons");
  const add = page.locator("section").filter({ hasText: "New coupon" });
  await add.getByLabel("Code").fill(code);
  await add.getByLabel("Description (staff only)").fill("For the test");
  await add.getByRole("button", { name: "Create coupon" }).click();
  await expect(add.getByRole("alert")).toHaveText("Percent off must be between 1 and 90");
  await expect(add.getByLabel("Description (staff only)")).toHaveValue("For the test");
  await add.getByLabel("Percent off", { exact: true }).last().fill("10");
  await add.getByRole("button", { name: "Create coupon" }).click();
  await expect(add.getByRole("status")).toBeVisible();
  expect(await coupon()).toMatchObject({ is_active: true });
  const row = page.locator("li").filter({ hasText: code });
  await row.getByText("Edit", { exact: true }).click();
  await row.getByLabel("Active").uncheck();
  await row.getByRole("button", { name: "Save coupon" }).click();
  await expect(row.getByRole("status")).toBeVisible();
  expect((await coupon()).is_active).toBe(false);
  await query("delete from public.coupons where code = $1", [code]);
});

test("stock: a wrong number says so, a right one is added once", async ({ page }) => {
  const [v] = await query(
    `select v.id, v.sku, l.on_hand from public.product_variants v join public.inventory_levels l on l.variant_id = v.id
     where v.sku like 'SMP-%' and l.track_inventory order by v.sku offset $1 limit 1`,
    [test.info().project.name === "mobile" ? 3 : 4],
  );
  const stock = async () =>
    (await query("select on_hand from public.inventory_levels where variant_id = $1", [v.id]))[0].on_hand;
  await signIn(page, "products");
  await page.goto(`/admin/inventory?q=${v.sku}`);
  const row = page.locator("form").filter({ has: page.locator(`input[value="${v.id}"]`) });
  await row.getByLabel("Change").fill("many");
  await row.getByLabel("Note").fill("From the supplier");
  await row.getByRole("button", { name: "Save" }).click();
  await expect(row.getByRole("alert")).toBeVisible();
  await expect(row.getByLabel("Note")).toHaveValue("From the supplier");
  await row.getByLabel("Change").fill("+3");
  await row.getByRole("button", { name: "Save" }).dblclick();
  await expect(row.getByRole("status")).toBeVisible();
  expect(await stock()).toBe(v.on_hand + 3);
});

test("landing pages: copying opens the copy, deleting asks first", async ({ page }) => {
  const slug = `ab-${test.info().project.name}-${Date.now()}`;
  const [{ id }] = await query(
    `insert into public.landing_pages (product_id, slug, title, headline)
     select id, $1, $1, $1 from public.products where status = 'active' limit 1 returning id`,
    [slug],
  );
  const pages = async () =>
    (await query("select id from public.landing_pages where slug like $1 || '%'", [slug])).length;
  await signIn(page, "marketing");
  await page.goto("/admin/landing-pages");
  await page.getByRole("row").filter({ hasText: slug }).getByRole("button", { name: "Copy" }).click();
  await page.waitForURL((u) => /landing-pages\/[0-9a-f-]{36}$/.test(u.pathname) && !u.pathname.endsWith(id));
  expect(await pages()).toBe(2);
  await page.getByRole("button", { name: "Delete landing page" }).click();
  await confirm(page, "Cancel");
  expect(await pages()).toBe(2);
  await page.getByRole("button", { name: "Delete landing page" }).click();
  await confirm(page, "Delete");
  await page.waitForURL("**/admin/landing-pages");
  expect(await pages()).toBe(1);
  await query("delete from public.landing_pages where id = $1", [id]);
});

test("refunds: requested on the order, then settled or rejected", async ({ page }) => {
  const number = await placeTestOrder(phone());
  await query("update public.orders set status = 'delivered' where number = $1", [number]);
  const refunds = () =>
    query(
      `select r.status, r.amount::int from public.refunds r join public.orders o on o.id = r.order_id where o.number = $1 order by r.created_at`,
      [number],
    );
  await signIn(page, "orders");
  await page.goto(`/admin/orders/${number}`);
  for (const reason of ["Broken cup", "Wrong colour"]) {
    await page.getByLabel("Amount (৳)").fill("10");
    await page.getByLabel("Reason", { exact: true }).fill(reason);
    await page.getByRole("button", { name: "Add refund request" }).click();
    await expect(page.getByLabel("Reason", { exact: true })).toHaveValue("");
  }
  await page.goto("/admin/refunds");
  const row = (reason: string) =>
    page
      .locator("li")
      .filter({ hasText: number.replace(/^SM-/, "") })
      .filter({ hasText: reason });
  await row("Broken cup").getByRole("button", { name: "Rejected" }).click();
  await confirm(page, "Reject");
  await expect(row("Broken cup").getByRole("button")).toHaveCount(0);
  await row("Wrong colour")
    .getByLabel(/Transaction ID/)
    .fill("TX1");
  await row("Wrong colour").getByRole("button", { name: "Refund complete" }).click();
  await expect(row("Wrong colour").getByRole("button")).toHaveCount(0);
  expect(await refunds()).toEqual([
    { status: "failed", amount: 1000 },
    { status: "completed", amount: 1000 },
  ]);
});

test("sign-in: a wrong password keeps the address and puts nothing into the link", async ({ page }) => {
  await query("delete from public.rate_limits");
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill("someone@pasara.local");
  await page.getByLabel("Password").fill("not-the-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "incorrect" })).toBeVisible();
  await expect(page.getByLabel("Email")).toHaveValue("someone@pasara.local");
  expect(page.url()).not.toContain("?");
});

test("each role only opens its own pages", async ({ page }) => {
  test.setTimeout(90_000);
  const closed = {
    orders: ["/admin/staff", "/admin/settings", "/admin/content", "/admin/products/new", "/admin/audit"],
    support: ["/admin/staff", "/admin/settings", "/admin/content", "/admin/reports", "/admin/coupons"],
    marketing: ["/admin/staff", "/admin/settings", "/admin/refunds", "/admin/products/new", "/admin/suppliers"],
    products: ["/admin/staff", "/admin/settings", "/admin/content", "/admin/customers", "/admin/orders"],
  };
  for (const [role, paths] of Object.entries(closed)) {
    await page.context().clearCookies();
    await signIn(page, role as keyof typeof ROLES);
    for (const path of paths) {
      await page.goto(path);
      await expect(page.getByText(/have access/).first(), `${role} ${path}`).toBeVisible();
    }
  }
});
