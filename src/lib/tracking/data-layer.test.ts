// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { sumValue, takaOf, track } from "./data-layer";

type W = Window & { dataLayer?: Record<string, unknown>[] };
const item = { item_id: "p1", item_name: "Thing", price: 150, quantity: 2 };

describe("track", () => {
  beforeEach(() => {
    (window as W).dataLayer = [];
    localStorage.clear();
  });

  it("pushes a BDT ecommerce event once per key", () => {
    track("view_item", [item], { key: "v1" });
    track("view_item", [item], { key: "v1" });
    const events = (window as W).dataLayer!.filter((e) => e.event === "view_item");
    expect(events).toHaveLength(1);
    const ec = events[0].ecommerce as { currency: string; value: number };
    expect(ec.currency).toBe("BDT");
    expect(ec.value).toBe(300);
  });

  it("fires a purchase only once for the same order, even after a reload", async () => {
    track("purchase", [item], { transaction_id: "SM-1", persist: true, key: "purchase:SM-1" });
    expect((window as W).dataLayer!.filter((e) => e.event === "purchase")).toHaveLength(1);
    // A reload loses the in-page memory (fresh module) but keeps localStorage.
    vi.resetModules();
    const fresh = await import("./data-layer");
    fresh.track("purchase", [item], { transaction_id: "SM-1", persist: true, key: "purchase:SM-1" });
    expect((window as W).dataLayer!.filter((e) => e.event === "purchase")).toHaveLength(1);
  });

  it("converts paisa to taka and sums lines without float drift", () => {
    expect(takaOf(12345)).toBe(123.45);
    expect(sumValue([{ ...item, price: 0.1, quantity: 3 }])).toBe(0.3);
  });
});
