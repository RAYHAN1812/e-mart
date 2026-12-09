import { Client } from "pg";

export const DB_URL = process.env.TEST_DATABASE_URL ?? "postgresql://postgres@localhost:54322/pasara_test";

export const ids = {
  headphones: "00000000-0000-4000-d000-000000000001",
  kettle: "00000000-0000-4000-d000-000000000002",
  fan: "00000000-0000-4000-d000-000000000003",
  draft: "00000000-0000-4000-d000-000000000004",
  headphonesProduct: "00000000-0000-4000-c000-000000000001",
  audioCategory: "00000000-0000-4000-a000-000000000002",
  electronicsCategory: "00000000-0000-4000-a000-000000000001",
};

export async function connect() {
  const c = new Client({ connectionString: DB_URL });
  await c.connect();
  return c;
}

export type Actor = { role: "anon" } | { role: "authenticated"; userId: string } | { role: "service_role" };

/** Runs fn inside a transaction as the given Supabase role. Rolls back unless commit is true. */
export async function as<T>(c: Client, actor: Actor, fn: () => Promise<T>, commit = false): Promise<T> {
  await c.query("begin");
  try {
    const claims = actor.role === "authenticated" ? { sub: actor.userId, role: "authenticated" } : { role: actor.role };
    await c.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims)]);
    await c.query(`set local role ${actor.role}`);
    const out = await fn();
    await c.query(commit ? "commit" : "rollback");
    return out;
  } catch (e) {
    await c.query("rollback");
    throw e;
  }
}

export async function createUser(c: Client, email: string, roleKey?: string): Promise<string> {
  const { rows } = await c.query("insert into auth.users (email) values ($1) returning id", [email]);
  const id = rows[0].id as string;
  if (roleKey) {
    await c.query(
      "insert into public.staff_members (user_id, role_id) select $1, id from public.roles where key = $2",
      [id, roleKey],
    );
  }
  return id;
}

export function orderPayload(over: Record<string, unknown> = {}) {
  return {
    customer: { name: "Sample Buyer", phone: "01711000000", email: "buyer@example.com" },
    address: { division: "Dhaka", district: "Dhaka", area: "dhanmondi", address_line: "House 1, Road 2" },
    payment_method: "cod",
    items: [{ variant_id: ids.kettle, quantity: 1 }],
    ...over,
  };
}

export async function placeOrder(c: Client, payload: Record<string, unknown>) {
  return as(
    c,
    { role: "service_role" },
    async () => {
      const { rows } = await c.query("select public.place_order($1::jsonb) as r", [JSON.stringify(payload)]);
      return rows[0].r as { order_id: string; number: string; grand_total: number; tracking_token: string };
    },
    true,
  );
}

export async function stock(c: Client, variantId: string) {
  const { rows } = await c.query("select on_hand, reserved from public.inventory_levels where variant_id = $1", [
    variantId,
  ]);
  return rows[0] as { on_hand: number; reserved: number };
}
