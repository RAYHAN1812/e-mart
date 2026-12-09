import { describe, expect, it } from "vitest";
import { canTransition, nextStatuses, orderStatuses, orderStatusLabel } from "./order-status";

describe("order status rules", () => {
  it("has a label for all ten statuses", () => {
    expect(orderStatuses).toHaveLength(10);
    for (const s of orderStatuses) expect(orderStatusLabel[s]).toBeTruthy();
  });
  it("follows the fulfilment path", () => {
    expect(canTransition("pending", "confirmed")).toBe(true);
    expect(canTransition("packed", "shipped")).toBe(true);
    expect(canTransition("out_for_delivery", "delivered")).toBe(true);
  });
  it("blocks skipping steps and reviving finished orders", () => {
    expect(canTransition("pending", "delivered")).toBe(false);
    expect(canTransition("delivered", "pending")).toBe(false);
    expect(nextStatuses("refunded")).toEqual([]);
  });
});
