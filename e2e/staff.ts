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
