import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser } from "./helpers";

let c: Client;
let manager: string;
let support: string;
let shopper: string;
const draft: Record<string, string> = {};

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  manager = await createUser(c, "manager@test.local", "order_manager");
  support = await createUser(c, "support@test.local", "support_agent");
  shopper = await createUser(c, "shopper@test.local");
  for (const status of ["open", "held", "approved", "rejected"]) {
    const { rows } = await c.query(
      `insert into public.checkout_drafts (session_key, status, phone) values (gen_random_uuid(), $1, '01712345678') returning id`,
      [status],
    );
    draft[status] = rows[0].id;
  }
}, 60_000);
afterAll(async () => c?.end());

const user = (userId: string) => ({ role: "authenticated" as const, userId });
const visible = (id: string) =>
  as(c, user(id), async () =>
    (await c.query("select status from public.checkout_drafts order by status")).rows.map((r) => r.status),
  );
const add = (author: string, id: string, body = "Called", as_ = author) =>
  as(c, user(as_), () =>
    c.query("insert into public.checkout_draft_comments (draft_id, author_id, body) values ($1, $2, $3)", [
      id,
      author,
      body,
    ]),
  );

describe("incomplete order review data", () => {
  it("shows held, approved and rejected checkouts only to staff who manage orders", async () => {
    expect(await visible(manager)).toEqual(["approved", "held", "open", "rejected"]);
    expect(await visible(support)).toEqual(["open"]);
    expect(await visible(shopper)).toEqual([]);
    await expect(
      as(c, { role: "anon" }, () => c.query("select 1 from public.checkout_draft_comments")),
    ).rejects.toThrow(/permission denied/);
  });

  it("lets only order staff comment, only in their own name, and never blank", async () => {
    await add(manager, draft.held);
    await expect(add(support, draft.open)).rejects.toThrow(/row-level security/);
    await expect(add(shopper, draft.open)).rejects.toThrow(/row-level security/);
    await expect(add(support, draft.held, "Fake", manager)).rejects.toThrow(/row-level security/);
    await expect(add(manager, draft.held, "   ")).rejects.toThrow(/check constraint/);
  });

  it("hides comments on held checkouts from other staff, keeps them unchangeable, and removes them with the record", async () => {
    await c.query("insert into public.checkout_draft_comments (draft_id, author_id, body) values ($1, $2, 'x')", [
      draft.held,
      manager,
    ]);
    const count = (id: string) =>
      as(c, user(id), async () => (await c.query("select 1 from public.checkout_draft_comments")).rowCount);
    expect(await count(manager)).toBe(1);
    expect(await count(support)).toBe(0);
    await expect(
      as(c, user(manager), () => c.query("update public.checkout_draft_comments set body = 'y'")),
    ).rejects.toThrow(/permission denied/);
    await c.query("delete from public.checkout_drafts where id = $1", [draft.held]);
    expect((await c.query("select 1 from public.checkout_draft_comments")).rowCount).toBe(0);
  });
});
