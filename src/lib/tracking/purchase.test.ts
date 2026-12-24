import { describe, expect, it } from "vitest";
import { purchaseCustomer, shouldTrackPurchase } from "./purchase";

const NOW = Date.parse("2026-12-22T12:00:00Z");
const o = (over: Partial<Parameters<typeof shouldTrackPurchase>[0]> = {}) => ({
  placed_at: "2026-12-22T11:59:00Z",
  status: "pending",
  payment_method: "cod",
  payment_status: "unpaid",
  ...over,
});

describe("shouldTrackPurchase", () => {
  it("counts a placed cash-on-delivery order", () => {
    expect(shouldTrackPurchase(o(), NOW)).toBe(true);
    expect(shouldTrackPurchase(o({ status: "delivered" }), NOW)).toBe(true);
  });
  it("counts an online order only once it is paid", () => {
    expect(shouldTrackPurchase(o({ payment_method: "sslcommerz", payment_status: "pending" }), NOW)).toBe(false);
    expect(shouldTrackPurchase(o({ payment_method: "bkash", payment_status: "failed" }), NOW)).toBe(false);
    expect(shouldTrackPurchase(o({ payment_method: "sslcommerz", payment_status: "paid" }), NOW)).toBe(true);
  });
  it("never counts cancelled, returned or refunded orders", () => {
    for (const status of ["cancelled", "returned", "refunded"])
      expect(shouldTrackPurchase(o({ status }), NOW)).toBe(false);
    expect(shouldTrackPurchase(o({ payment_status: "refunded" }), NOW)).toBe(false);
    expect(shouldTrackPurchase(o({ payment_status: "failed" }), NOW)).toBe(false);
  });

  it("does not count someone opening an old confirmation link again", () => {
    expect(shouldTrackPurchase(o({ placed_at: "2026-12-21T12:00:01Z" }), NOW)).toBe(true);
    expect(shouldTrackPurchase(o({ placed_at: "2026-12-21T11:00:00Z" }), NOW)).toBe(false);
  });
});

describe("purchaseCustomer", () => {
  const order = { customer_name: " mohammad  abdul gaffer ", phone: "01873291912", address_line: "hajiganj,chadpur" };
  it("splits the name and writes the phone the international way", () => {
    expect(purchaseCustomer(order)).toEqual({
      first_name: "mohammad",
      last_name: "abdul gaffer",
      phone: "+8801873291912",
      country: "bd",
      address: "hajiganj,chadpur",
    });
    expect(purchaseCustomer({ ...order, phone: "+880 1873-291912" })!.phone).toBe("+8801873291912");
    expect(purchaseCustomer({ ...order, customer_name: "Rahim" })).toMatchObject({
      first_name: "Rahim",
      last_name: "",
    });
  });
  it("gives nothing without a real mobile number", () => {
    expect(purchaseCustomer({ ...order, phone: "12345" })).toBeNull();
  });
});
