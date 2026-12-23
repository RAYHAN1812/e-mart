import { execSync } from "node:child_process";
import type { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { as, connect, createUser, type Actor } from "./helpers";

let c: Client;
let owner: string;
let support: string;

beforeAll(async () => {
  execSync("scripts/db-local-reset.sh", {
    stdio: "ignore",
    env: { ...process.env, PGHOST: process.env.PGHOST ?? "/tmp" },
  });
  c = await connect();
  owner = await createUser(c, "owner@example.com", "super_admin");
  support = await createUser(c, "support@example.com", "support_agent");
});
afterAll(async () => c?.end());

const server: Actor = { role: "service_role" };
const note = (who: Actor, message: string, reference: string | null = null) =>
  as(
    c,
    who,
    () => c.query("select public.note_problem('courier', 'Book with Steadfast', $1, $2)", [message, reference]),
    true,
  );

describe("problem list", () => {
  it("counts the same problem of one day in one row and keeps the latest reference", async () => {
    await note(server, "HTTP 500", "a");
    await note(server, "HTTP 500", "b");
    await note(server, "HTTP 401");
    const { rows } = await c.query("select message, times, reference from problem_log order by id");
    expect(rows).toEqual([
      { message: "HTTP 500", times: 2, reference: "b" },
      { message: "HTTP 401", times: 1, reference: null },
    ]);
  });

  it("only the server writes, and only staff who may read the audit log see it", async () => {
    const read = (who: Actor) => as(c, who, async () => (await c.query("select id from problem_log")).rowCount);
    expect(await read({ role: "authenticated", userId: owner })).toBe(2);
    expect(await read({ role: "authenticated", userId: support })).toBe(0);
    await expect(read({ role: "anon" })).rejects.toThrow(/permission denied/);
    await expect(note({ role: "anon" }, "x")).rejects.toThrow(/permission denied/);
    await expect(note({ role: "authenticated", userId: owner }, "x")).rejects.toThrow(/permission denied/);
    await expect(
      as(c, { role: "authenticated", userId: owner }, () => c.query("delete from problem_log")),
    ).rejects.toThrow(/permission denied/);
  });

  it("forgets after 30 days and stops at 200 different problems a day", async () => {
    await c.query(
      "update problem_log set day = day - 31, last_at = last_at - interval '31 days' where message = 'HTTP 401'",
    );
    for (let i = 0; i < 205; i++) await note(server, `flood ${i}`);
    const { rows } = await c.query("select count(*)::int as n, bool_or(message = 'HTTP 401') as old from problem_log");
    expect(rows[0]).toEqual({ n: 200, old: false });
  });
});
