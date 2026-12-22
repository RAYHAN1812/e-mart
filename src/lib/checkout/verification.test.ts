import { describe, expect, it } from "vitest";
import { decide, hasNoHistory, steadfastPart, type FraudCheckerPart, type SteadfastPart } from "./verification";
import { defaultVerificationSettings, parseVerificationSettings } from "./verification-settings";
import type { SteadfastFraudScore } from "@/lib/couriers/steadfast";

const score = (o: Partial<SteadfastFraudScore> = {}): SteadfastFraudScore => ({
  phone: "01712345678",
  deliveryRatio: null,
  cancellationRatio: null,
  returnRatio: null,
  volumeBand: null,
  volumeRange: null,
  deliveredCount: null,
  cancelledCount: null,
  totalReports: null,
  doubtfulReports: false,
  fraudCategories: [],
  ...o,
});
const rules = { ...defaultVerificationSettings, enabled: true, minSteadfastRate: 60 };
const sf = (ratePct: number | null, extra: Partial<Extract<SteadfastPart, { state: "ok" }>> = {}): SteadfastPart => ({
  state: "ok",
  ratePct,
  basis: ratePct == null ? null : "provider_delivery_ratio",
  delivered: null,
  cancelled: null,
  totalReports: null,
  checkedAt: "2026-12-22T00:00:00Z",
  ...extra,
});
const fcOk: FraudCheckerPart = {
  state: "ok",
  checkedAt: "x",
  data: {
    phone: null,
    totalParcels: 3,
    totalDelivered: 2,
    totalCancelled: 1,
    deliveryRate: null,
    riskStatus: null,
    couriers: [],
  },
};

describe("steadfastPart", () => {
  it("uses the provider's own delivery_ratio", () => {
    const p = steadfastPart(score({ deliveryRatio: 72.5, deliveredCount: 1, cancelledCount: 1 }), "t");
    expect(p).toMatchObject({ state: "ok", ratePct: 72.5, basis: "provider_delivery_ratio" });
  });
  it("derives delivered/(delivered+cancelled) only when the ratio is missing and counts exist", () => {
    const p = steadfastPart(score({ deliveredCount: 3, cancelledCount: 1 }), "t");
    expect(p).toMatchObject({ ratePct: 75, basis: "derived_from_counts" });
  });
  it("never turns missing data into zero", () => {
    const p = steadfastPart(score(), "t");
    expect(p).toMatchObject({ ratePct: null, basis: null, delivered: null, cancelled: null });
    expect(p.state === "ok" && hasNoHistory(p)).toBe(true);
  });
});

describe("decide", () => {
  it("passes above the threshold", () => {
    expect(decide(rules, { steadfast: sf(85), fraudchecker: fcOk }).decision).toBe("pass");
  });
  it("passes at exactly the threshold", () => {
    expect(decide(rules, { steadfast: sf(60), fraudchecker: fcOk }).decision).toBe("pass");
  });
  it("holds below the threshold, and only when the rule says hold", () => {
    const r = decide(rules, { steadfast: sf(59.99), fraudchecker: fcOk });
    expect(r.decision).toBe("hold");
    expect(r.reasons[0]).toMatch(/59\.99%.*60%/);
    expect(decide({ ...rules, onLowRate: "allow" }, { steadfast: sf(10), fraudchecker: fcOk }).decision).toBe("pass");
  });
  it("follows the no-history setting", () => {
    const none = sf(null, { delivered: 0, cancelled: 0, totalReports: 0 });
    expect(decide(rules, { steadfast: none, fraudchecker: fcOk }).decision).toBe("pass");
    expect(decide({ ...rules, onNoHistory: "hold" }, { steadfast: none, fraudchecker: fcOk }).decision).toBe("hold");
  });
  it("follows the Steadfast-unavailable setting (timeout, failure, limit)", () => {
    const down: SteadfastPart = { state: "unavailable", error: "Steadfast took too long to answer." };
    expect(decide(rules, { steadfast: down, fraudchecker: fcOk }).decision).toBe("pass");
    const r = decide({ ...rules, onSteadfastUnavailable: "hold" }, { steadfast: down, fraudchecker: fcOk });
    expect(r.decision).toBe("hold");
    expect(r.reasons.join(" ")).toMatch(/too long/);
  });
  it("treats FraudChecker separately: unavailable follows its own rule, statistics never change the rate", () => {
    const down: FraudCheckerPart = { state: "unavailable", error: "FraudChecker's own limit is reached." };
    expect(decide(rules, { steadfast: sf(90), fraudchecker: down }).decision).toBe("pass");
    expect(
      decide({ ...rules, onFraudCheckerUnavailable: "hold" }, { steadfast: sf(90), fraudchecker: down }).decision,
    ).toBe("hold");
    expect(decide(rules, { steadfast: sf(90), fraudchecker: { state: "disabled" } }).decision).toBe("pass");
  });
});

describe("settings", () => {
  it("is off by default and falls back to the default on bad data", () => {
    expect(defaultVerificationSettings.enabled).toBe(false);
    expect(parseVerificationSettings({ enabled: true, minSteadfastRate: 500 }).enabled).toBe(false);
    expect(parseVerificationSettings({ enabled: true, minSteadfastRate: 70 })).toMatchObject({
      enabled: true,
      minSteadfastRate: 70,
      onLowRate: "hold",
    });
  });
});
