import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const store = vi.hoisted(() => new Map<string, { payload: unknown; fetched_at: string }>());
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => ({
      select: () => ({
        eq: (_c: string, provider: string) => ({
          eq: (_d: string, phone: string) => ({
            maybeSingle: async () => ({ data: store.get(`${provider}:${phone}`) ?? null }),
          }),
        }),
      }),
      upsert: async (row: { provider: string; phone: string; payload: unknown; fetched_at: string }) => {
        store.set(`${row.provider}:${row.phone}`, { payload: row.payload, fetched_at: row.fetched_at });
        return {};
      },
      delete: () => ({ eq: () => ({ lt: async () => ({}) }) }),
    }),
  }),
}));
const limiter = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/rate-limit", () => ({ allow: limiter }));

import { peekFraudCheck, runFraudCheck } from "./fraudchecker";

const body = {
  success: true,
  total_parcels: 9,
  total_delivered: 8,
  total_cancelled: 1,
  delivery_rate: 88.89,
  risk_status: "Z",
};
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  store.clear();
  limiter.mockClear();
  limiter.mockResolvedValue(true);
  vi.stubEnv("FRAUDCHECKER_API_KEY", "k");
  fetchMock = vi.fn(async () => new Response(JSON.stringify(body)));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("FraudChecker saved results", () => {
  it("never calls FraudChecker when only looking for a saved result", async () => {
    expect(await peekFraudCheck("01712345678")).toEqual({ state: "none" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(limiter).not.toHaveBeenCalled();
  });

  it("first click looks up once and saves; a second order with the same phone reuses it", async () => {
    const first = await runFraudCheck("01712345678");
    expect(first).toMatchObject({ state: "ok", fromCache: false });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    // another order, the number written differently
    const peeked = await peekFraudCheck("+8801712345678");
    expect(peeked).toMatchObject({ state: "ok", fromCache: true });
    const again = await runFraudCheck("8801712345678");
    expect(again).toMatchObject({ state: "ok", fromCache: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(limiter).toHaveBeenCalledTimes(1);
  });

  it("stops reusing a result after 6 hours", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-21T00:00:00Z"));
    await runFraudCheck("01712345678");
    vi.setSystemTime(new Date("2026-12-21T05:59:00Z"));
    expect((await peekFraudCheck("01712345678")).state).toBe("ok");
    vi.setSystemTime(new Date("2026-12-21T06:01:00Z"));
    expect((await peekFraudCheck("01712345678")).state).toBe("none");
    expect(await runFraudCheck("01712345678")).toMatchObject({ fromCache: false });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("refresh asks again even with a saved result, and still counts against the limit", async () => {
    await runFraudCheck("01712345678");
    await runFraudCheck("01712345678", true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(limiter).toHaveBeenCalledTimes(2);
    expect(limiter).toHaveBeenCalledWith("fraudchecker_lookup", "shop", 30, 3600, true);
  });

  it("makes no request when the hourly limit is reached or can't be checked (fails closed)", async () => {
    limiter.mockResolvedValue(false);
    const r = await runFraudCheck("01712345678");
    expect(r).toMatchObject({ state: "error" });
    expect((r as { error: string }).error).toMatch(/paused/);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("still serves a saved result when the limit is reached", async () => {
    await runFraudCheck("01712345678");
    limiter.mockResolvedValue(false);
    expect(await runFraudCheck("01712345678")).toMatchObject({ state: "ok", fromCache: true });
  });

  it("rejects an invalid phone without a request", async () => {
    const r = await runFraudCheck("12345");
    expect(r).toMatchObject({ state: "error" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("does not save failures and shows a safe message", async () => {
    fetchMock.mockResolvedValueOnce(new Response("oops", { status: 500 }));
    const r = await runFraudCheck("01712345678");
    expect(r).toMatchObject({ state: "error" });
    expect(store.size).toBe(0);
    expect(JSON.stringify(r)).not.toContain("api_key");
  });

  it("shares one lookup between two simultaneous requests for the same phone", async () => {
    const [a, b] = await Promise.all([runFraudCheck("01712345678"), runFraudCheck("01712345678")]);
    expect(a).toEqual(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
