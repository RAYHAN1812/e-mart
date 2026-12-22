import { beforeEach, describe, expect, it, vi } from "vitest";

const rpc = vi.fn();
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ rpc }) }));
import { cleanMessage, noteProblem } from "./monitor";

beforeEach(() => {
  rpc.mockReset().mockReturnValue({ abortSignal: async () => ({ error: null }) });
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("cleanMessage", () => {
  it.each([
    ["Key (phone)=(01712345678) already exists", "Key (phone)=([number]) already exists"],
    ["ফোন ০১৭১২৩৪৫৬৭৮ ভুল", "ফোন [number] ভুল"],
    ["call +880 1712-345678 now", "call [number] now"],
    ["no user buyer@example.com", "no user [email]"],
    ["GET https://x.test/a?key=secret failed", "GET [address] failed"],
    ["bad token eyJhbGciOiJIUzI1NiJ9.abc.def", "bad token [key]"],
    ["row 00000000-0000-4000-d000-000000000001 gone", "row [id] gone"],
  ])("takes personal and secret parts out of %s", (from, to) => expect(cleanMessage(new Error(from))).toBe(to));

  it("keeps the database's error code and stays short", () => {
    expect(cleanMessage({ message: "canceling statement", code: "57014" })).toBe("canceling statement (57014)");
    expect(cleanMessage("x ".repeat(400)).length).toBeLessThanOrEqual(300);
    expect(cleanMessage(undefined)).toBe("Unknown error");
  });
});

describe("noteProblem", () => {
  it("saves the cleaned text once, not on every repeat", async () => {
    await noteProblem("courier", "Book with Steadfast", "HTTP 500 for 01712345678", "ref-1");
    await noteProblem("courier", "Book with Steadfast", "HTTP 500 for 01712345678", "ref-2");
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith("note_problem", {
      p_kind: "courier",
      p_place: "Book with Steadfast",
      p_message: "HTTP 500 for [number]",
      p_reference: "ref-1",
    });
  });

  it("never throws, even when the database is what failed", async () => {
    rpc.mockImplementation(() => {
      throw new Error("no database");
    });
    await expect(noteProblem("order", "Place an order", new Error("fetch failed"))).resolves.toBeUndefined();
  });
});
