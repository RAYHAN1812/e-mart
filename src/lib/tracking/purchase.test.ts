import { describe, expect, it } from "vitest";
import { shouldTrackPurchase } from "./purchase";

const o = (over: Partial<Parameters<typeof shouldTrackPurchase>[0]> = {}) => ({
  status: "pending",
  payment_method: "cod",
  payment_status: "unpaid",
  ...over,
});

describe("shouldTrackPurchase", () => {
  it("counts a placed cash-on-delivery order", () => {
    expect(shouldTrackPurchase(o())).toBe(true);
    expect(shouldTrackPurchase(o({ status: "delivered" }))).toBe(true);
  });
  it("counts an online order only once it is paid", () => {
    expect(shouldTrackPurchase(o({ payment_method: "sslcommerz", payment_status: "pending" }))).toBe(false);
    expect(shouldTrackPurchase(o({ payment_method: "bkash", payment_status: "failed" }))).toBe(false);
    expect(shouldTrackPurchase(o({ payment_method: "sslcommerz", payment_status: "paid" }))).toBe(true);
  });
  it("never counts cancelled, returned or refunded orders", () => {
    for (const status of ["cancelled", "returned", "refunded"]) expect(shouldTrackPurchase(o({ status }))).toBe(false);
    expect(shouldTrackPurchase(o({ payment_status: "refunded" }))).toBe(false);
    expect(shouldTrackPurchase(o({ payment_status: "failed" }))).toBe(false);
  });
});
