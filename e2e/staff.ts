import type { Page } from "@playwright/test";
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

/** Places a cash-on-delivery order for the sample product, the way the server does, and returns its number. */
export async function placeTestOrder(phone: string): Promise<string> {
  const c = new pg.Client({ connectionString: process.env.E2E_DB_URL });
  await c.connect();
  try {
    await c.query("begin; set local role service_role");
    const { rows } = await c.query("select public.place_order($1::jsonb) ->> 'number' as n", [
      JSON.stringify({
        customer: { name: "E2E Buyer", phone },
        address: { division: "Dhaka", district: "Dhaka", area: "dhanmondi", address_line: "House 1, Road 2" },
        payment_method: "cod",
        items: [{ variant_id: "074773eb-de14-518b-8e35-d6472da08a1f", quantity: 1 }],
      }),
    ]);
    await c.query("commit");
    return rows[0].n;
  } finally {
    await c.end();
  }
}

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
