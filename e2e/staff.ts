import { expect, type Page, type Route } from "@playwright/test";
import pg from "pg";

/** Runs one statement on the local test database. */
export async function query(sql: string, args: unknown[] = []) {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  try {
    return (await c.query(sql, args)).rows;
  } finally {
    await c.end();
  }
}

/** Creates the staff accounts a test signs in with, so it also runs on a freshly built database. */
export async function ensureStaff(accounts: Record<string, string>) {
  for (const [email, role] of Object.entries(accounts))
    await query(
      `with u as (insert into auth.users (email) values ($1) on conflict (email) do update set email = excluded.email returning id)
       insert into public.staff_members (user_id, role_id) select u.id, r.id from u, public.roles r where r.key = $2
       on conflict (user_id) do update set role_id = excluded.role_id, active = true`,
      [email, role],
    );
}

/** Signs in on the staff page. Clears the sign-in limits first, because tests sign in far more often than people do. */
export async function staffSignIn(page: Page, email: string) {
  await query("delete from public.rate_limits");
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(process.env.LOCAL_DEV_PASSWORD ?? "local-dev-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/admin(?!\/login)/);
}

/** The sample product that the test orders buy. */
export const VARIANT = "074773eb-de14-518b-8e35-d6472da08a1f";

/**
 * Presses the order button on a product card of /products. The card is found by its product, never by the button's
 * words or its place in the list: grid-and-menu.spec.ts runs at the same time and saves other words for that button,
 * and the first cards can sell out or end a flash sale while several tests buy them. This one has neither problem.
 */
export async function orderFromCard(page: Page) {
  const slug = "sample-handloom-saree";
  await query(
    `update public.inventory_levels l set on_hand = l.reserved + 20 from public.product_variants v
     join public.products p on p.id = v.product_id where l.variant_id = v.id and p.slug = $1 and l.on_hand - l.reserved < 10`,
    [slug],
  );
  await page.goto("/products");
  const card = page.locator("main article", { has: page.locator(`a[href="/product/${slug}"]`) });
  const button = card.getByRole("button");
  await expect(button).toHaveAccessibleName(/^.+: Sample handloom saree$/);
  // A press before the page is ready for it does nothing, so it is repeated until the checkout opens.
  await expect(async () => {
    if (!page.url().includes("/checkout")) await button.click({ timeout: 3_000 });
    await expect(page).toHaveURL(/\/checkout\?now=1$/, { timeout: 5_000 });
  }).toPass({ timeout: 30_000 });
}

/** Places a cash-on-delivery order for the sample product, the way the server does, and returns its number. */
export async function placeTestOrder(phone: string): Promise<string> {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  try {
    // So many tests order it that it could sell out halfway.
    await c.query(
      "update public.inventory_levels set on_hand = reserved + 20 where variant_id = $1 and on_hand - reserved < 5",
      [VARIANT],
    );
    await c.query("begin; set local role service_role");
    const { rows } = await c.query("select public.place_order($1::jsonb) ->> 'number' as n", [
      JSON.stringify({
        customer: { name: "E2E Buyer", phone },
        address: { division: "Dhaka", district: "Dhaka", area: "dhanmondi", address_line: "House 1, Road 2" },
        payment_method: "cod",
        items: [{ variant_id: VARIANT, quantity: 1 }],
      }),
    ]);
    await c.query("commit");
    return rows[0].n;
  } finally {
    await c.end();
  }
}

/** What a form of the admin says when its save never reached the shop. */
export const NO_ANSWER = /No answer from the shop/;

/** Lets the next saves fail the way a lost connection does. Returns how to bring it back. */
export async function loseConnection(page: Page) {
  const cut = (route: Route) => (route.request().method() === "POST" ? route.abort() : route.fallback());
  await page.route("**/admin/**", cut);
  return () => page.unroute("**/admin/**", cut);
}

/** Answers the question a button of the admin asks first. */
export const confirm = (page: Page, name: string) =>
  page.getByRole("alertdialog").getByRole("button", { name, exact: true }).click();

/** A phone number no other test uses. The start picks the answers of the stand-in couriers (scripts/mock-providers.mjs). */
export const newPhone = (start = "017") =>
  start +
  String(Math.random())
    .slice(2, 13 - start.length)
    .padEnd(11 - start.length, "0");

/** A picture in one colour with a black top left corner, made in the browser. */
export async function picture(page: Page, colour: string, width = 600, height = 600) {
  const base64 = await page.evaluate(
    ([fill, w, h]) => {
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [w, h];
      const pen = canvas.getContext("2d")!;
      pen.fillStyle = fill;
      pen.fillRect(0, 0, w, h);
      pen.fillStyle = "black";
      pen.fillRect(0, 0, w / 10, h / 10);
      return canvas.toDataURL("image/png").split(",")[1]!;
    },
    [colour, width, height] as const,
  );
  return { name: `${colour}.png`, mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}
