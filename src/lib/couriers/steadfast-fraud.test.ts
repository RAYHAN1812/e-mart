import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { getSteadfastFraudScore } from "./steadfast";
import { normalizePhone } from "@/lib/admin/phone-history";

const reply = (status: number, body: unknown) =>
  vi
    .fn()
    .mockResolvedValue(new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } }));

beforeEach(() => {
  vi.stubEnv("STEADFAST_API_KEY", "k");
  vi.stubEnv("STEADFAST_SECRET_KEY", "s");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("getSteadfastFraudScore", () => {
  it("parses the documented fields and sends the keys as headers", async () => {
    const f = reply(200, {
      status: 200,
      phone: "01712345678",
      delivery_ratio: 80,
      cancellation_ratio: 15,
      return_ratio: 5,
      volume_band: "low",
      volume_range: "2",
      delivered_count: null,
      cancelled_count: null,
      total_reports: 1,
      doubtful_reports: false,
      fraud_categories: ["fake order"],
    });
    vi.stubGlobal("fetch", f);
    const r = await getSteadfastFraudScore("01712345678");
    expect(r).toMatchObject({ deliveryRatio: 80, cancellationRatio: 15, deliveredCount: null, totalReports: 1 });
    expect(r.fraudCategories).toEqual(["fake order"]);
    expect(String(f.mock.calls[0][0])).toContain("/fraud_check/score/01712345678");
    expect(f.mock.calls[0][1].headers).toMatchObject({ "Api-Key": "k", "Secret-Key": "s" });
  });

  it("explains 403, 404 and 429 without inventing data", async () => {
    vi.stubGlobal("fetch", reply(403, { message: "Forbidden" }));
    await expect(getSteadfastFraudScore("01712345678")).rejects.toThrow(/didn't allow/);
    vi.stubGlobal("fetch", reply(404, { message: "Not found" }));
    await expect(getSteadfastFraudScore("01712345678")).rejects.toThrow(/no customer lookup/);
    vi.stubGlobal("fetch", reply(429, { message: "Too many" }));
    await expect(getSteadfastFraudScore("01712345678")).rejects.toThrow(/limit/);
  });

  it("rejects an unexpected 200 body and bad phone numbers", async () => {
    vi.stubGlobal("fetch", reply(200, { status: 200, hello: "world" }));
    await expect(getSteadfastFraudScore("01712345678")).rejects.toThrow(/doesn't understand/);
    await expect(getSteadfastFraudScore("123")).rejects.toThrow(/valid/);
  });
});

describe("normalizePhone", () => {
  it("accepts Latin, +880, 880 and Bangla digits", () => {
    for (const v of [
      "01712345678",
      "+8801712345678",
      "8801712345678",
      "০১৭১২৩৪৫৬৭৮",
      "+৮৮০ ১৭১২-৩৪৫৬৭৮",
      " 017 1234 5678 ",
    ])
      expect(normalizePhone(v)).toBe("01712345678");
    expect(normalizePhone("0171234567")).toBeNull();
    expect(normalizePhone("02123456789")).toBeNull();
  });
});
