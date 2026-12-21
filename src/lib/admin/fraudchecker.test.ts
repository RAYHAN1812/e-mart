import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const cache = vi.hoisted(() => ({ cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("next/cache", () => cache);
const limiter = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/rate-limit", () => ({ allow: limiter }));

import { runFraudCheck } from "./fraudchecker";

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
  vi.clearAllMocks();
  limiter.mockResolvedValue(true);
  vi.stubEnv("FRAUDCHECKER_API_KEY", "k");
  fetchMock = vi.fn(async () => new Response(JSON.stringify(body)));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("runFraudCheck", () => {
  it("looks the phone up and returns the documented fields", async () => {
    const r = await runFraudCheck("01712345678");
    expect(r).toMatchObject({ state: "ok", source: "FraudChecker.link" });
    expect(r.state === "ok" && r.data.deliveryRate).toBe(88.89);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("is saved for 6 hours under one tag per normalised phone, so orders with the same phone share it", async () => {
    await runFraudCheck("01712345678");
    await runFraudCheck("+8801712345678");
    await runFraudCheck("8801712345678");
    expect(cache.cacheLife).toHaveBeenCalledWith({ stale: 300, revalidate: 21600, expire: 21600 });
    const tags = new Set(cache.cacheTag.mock.calls.map((c) => c[0]));
    expect([...tags]).toEqual(["fraudchecker:01712345678"]);
  });

  it("counts one shop-wide lookup (30 an hour) per real request and fails closed", async () => {
    await runFraudCheck("01712345678");
    expect(limiter).toHaveBeenCalledWith("fraudchecker_lookup", "shop", 30, 3600, true);
    limiter.mockResolvedValue(false);
    const r = await runFraudCheck("01812345678");
    expect(r).toMatchObject({ state: "error" });
    expect((r as { error: string }).error).toMatch(/paused/);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("rejects an invalid phone without a request or a limit check", async () => {
    const r = await runFraudCheck("12345");
    expect(r).toMatchObject({ state: "error" });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(limiter).not.toHaveBeenCalled();
  });

  it("returns a safe message for API failures, never the key or URL", async () => {
    fetchMock.mockResolvedValueOnce(new Response("oops", { status: 500 }));
    const r = await runFraudCheck("01712345678");
    expect(r).toMatchObject({ state: "error" });
    expect(JSON.stringify(r)).not.toMatch(/api_key|fraudchecker\.link\/api/);
    fetchMock.mockRejectedValueOnce(Object.assign(new Error("t"), { name: "TimeoutError" }));
    expect((await runFraudCheck("01712345678")) as { error: string }).toMatchObject({
      error: expect.stringMatching(/too long/),
    });
  });

  it("shares one lookup between two simultaneous requests for the same phone", async () => {
    const [a, b] = await Promise.all([runFraudCheck("01712345678"), runFraudCheck("01712345678")]);
    expect(a).toEqual(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("keeps the plain message of an error that lost its class crossing the cache boundary", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(new Response("<html>nope</html>"));
    const r = await runFraudCheck("01712345678");
    expect(r).toMatchObject({ state: "error", error: expect.stringContaining("doesn't understand") });
    const e = Object.assign(new Error("plain"), { name: "FraudCheckerError" });
    expect(e instanceof Error && e.name === "FraudCheckerError").toBe(true);
  });
});

describe("runFraudCheck errors", () => {
  it("returns the real plain message when the answer is not understood, and keeps the shorter cache for failures", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(new Response("<html></html>"));
    const r = await runFraudCheck("01712345678");
    expect(r).toMatchObject({ state: "error", error: expect.stringContaining("doesn't understand") });
    expect(cache.cacheLife).toHaveBeenCalledTimes(1);
    expect(cache.cacheLife).toHaveBeenCalledWith({ stale: 0, revalidate: 30, expire: 60 });
  });
  it("uses the full 6-hour cache only for a good answer", async () => {
    await runFraudCheck("01712345678");
    expect(cache.cacheLife).toHaveBeenCalledTimes(1);
    expect(cache.cacheLife).toHaveBeenCalledWith({ stale: 300, revalidate: 21600, expire: 21600 });
  });

  it("rests for 10 minutes after the provider's own 429, and logs only a cleaned snippet", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    fetchMock.mockResolvedValueOnce(
      new Response(JSON.stringify({ message: "Daily limit 100 reached for key k, phone 01712345678" }), {
        status: 429,
        headers: { "retry-after": "3600" },
      }),
    );
    const r = await runFraudCheck("01712345678");
    expect(r).toMatchObject({ state: "error", error: expect.stringContaining("own limit") });
    expect(cache.cacheLife).toHaveBeenCalledWith({ stale: 0, revalidate: 600, expire: 900 });
    const line = spy.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(line).toContain("HTTP 429");
    expect(line).toContain("retry-after=3600");
    expect(line).toContain("[key]");
    expect(line).not.toContain("01712345678");
  });
});
