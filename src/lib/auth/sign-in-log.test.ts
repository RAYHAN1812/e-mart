import { beforeEach, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const allow = vi.hoisted(() => vi.fn());
vi.mock("@/lib/rate-limit", () => ({ allow }));
const insert = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ from: () => ({ insert }) }) }));

import { maskEmail, recordSignIn } from "./sign-in-log";

beforeEach(() => {
  allow.mockReset().mockResolvedValue(true);
  insert.mockReset().mockResolvedValue({ error: null });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

it("keeps only the start of the address", () => {
  expect(maskEmail("Owner.Name@Example.com")).toBe("ow…@example.com");
  expect(maskEmail("a@b.co")).toBe("a…@b.co");
});

it("notes who signed in, and never writes the full address to the log or the server output", async () => {
  await recordSignIn("owner@example.com", "signed in", "user-1");
  await recordSignIn("owner@example.com", "wrong email or password");
  expect(insert.mock.calls.map(([row]) => [row.actor_id, row.new_data])).toEqual([
    ["user-1", { name: "ow…@example.com", outcome: "signed in" }],
    [null, { name: "ow…@example.com", outcome: "wrong email or password" }],
  ]);
  expect(JSON.stringify(vi.mocked(console.warn).mock.calls)).not.toContain("owner@");
});

it("a flood of refused attempts stops being written, and a broken log never stops a sign-in", async () => {
  allow.mockResolvedValue(false);
  await recordSignIn("x@example.com", "too many attempts");
  expect(insert).not.toHaveBeenCalled();
  insert.mockRejectedValue(new Error("down"));
  await expect(recordSignIn("x@example.com", "signed in", "u")).resolves.toBeUndefined();
});
