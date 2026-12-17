import { describe, expect, it } from "vitest";
import { segmentOf } from "./segments";

const now = new Date("2026-12-17T00:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000).toISOString();

describe("segmentOf", () => {
  it("treats a first-time or order-less customer as new", () => {
    expect(segmentOf({ order_count: 0, total_spent: 0, last_order_at: null }, now)).toBe("new");
    expect(segmentOf({ order_count: 1, total_spent: 50_000, last_order_at: daysAgo(3) }, now)).toBe("new");
  });
  it("grows from returning to frequent to VIP", () => {
    expect(segmentOf({ order_count: 2, total_spent: 90_000, last_order_at: daysAgo(10) }, now)).toBe("returning");
    expect(segmentOf({ order_count: 5, total_spent: 400_000, last_order_at: daysAgo(10) }, now)).toBe("frequent");
    expect(segmentOf({ order_count: 3, total_spent: 2_000_000, last_order_at: daysAgo(10) }, now)).toBe("vip");
    expect(segmentOf({ order_count: 10, total_spent: 100_000, last_order_at: daysAgo(10) }, now)).toBe("vip");
  });
  it("marks long-quiet customers inactive", () => {
    expect(segmentOf({ order_count: 8, total_spent: 3_000_000, last_order_at: daysAgo(120) }, now)).toBe("inactive");
  });
});
