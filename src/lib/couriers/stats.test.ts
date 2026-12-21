import { describe, expect, it } from "vitest";
import { groupStatus, summariseCouriers, type ShipmentRow } from "./stats";

const row = (courier: string, status: string, over: Partial<ShipmentRow> = {}): ShipmentRow => ({
  courier,
  status,
  cod_amount: 10000,
  booked_at: "2026-12-01T00:00:00Z",
  updated_at: "2026-12-02T00:00:00Z",
  last_synced_at: null,
  ...over,
});

describe("status mapping is per courier", () => {
  it("maps Steadfast statuses", () => {
    expect(groupStatus("steadfast", "delivered")).toBe("delivered");
    expect(groupStatus("steadfast", "partial_delivered")).toBe("delivered");
    expect(groupStatus("steadfast", "cancelled")).toBe("cancelled");
    expect(groupStatus("steadfast", "in_review")).toBe("pending");
    expect(groupStatus("steadfast", "delivered_approval_pending")).toBe("pending");
    expect(groupStatus("steadfast", "hold")).toBe("hold");
  });
  it("maps Pathao events, with or without the order. prefix", () => {
    expect(groupStatus("pathao", "order.delivered")).toBe("delivered");
    expect(groupStatus("pathao", "in-transit")).toBe("in_transit");
    expect(groupStatus("pathao", "assigned-for-delivery")).toBe("out_for_delivery");
    expect(groupStatus("pathao", "returned")).toBe("returned");
    expect(groupStatus("pathao", "delivery-failed")).toBe("failed");
    expect(groupStatus("pathao", "pickup-requested")).toBe("pending");
  });
  it("does not assume the two couriers share codes", () => {
    expect(groupStatus("steadfast", "in-transit")).toBe("other");
    expect(groupStatus("pathao", "partial_delivered")).toBe("delivered");
    expect(groupStatus("pathao", "something-new")).toBe("other");
    expect(groupStatus("redx", "delivered")).toBe("other");
  });
});

describe("summariseCouriers", () => {
  it("counts per courier, computes rates from finished shipments only, and sums COD", () => {
    const { couriers } = summariseCouriers([
      row("steadfast", "delivered"),
      row("steadfast", "delivered"),
      row("steadfast", "cancelled"),
      row("steadfast", "pending"),
      row("pathao", "returned"),
      row("pathao", "in-transit"),
      row("pathao", "delivered", { last_synced_at: "2026-12-05T00:00:00Z" }),
    ]);
    const sf = couriers.find((c) => c.courier === "steadfast")!;
    expect(sf.total).toBe(4);
    expect(sf.counts.delivered).toBe(2);
    expect(sf.finished).toBe(3);
    expect(sf.successRate).toBe(67);
    expect(sf.returnRate).toBe(33);
    expect(sf.codValue).toBe(40000);
    const pa = couriers.find((c) => c.courier === "pathao")!;
    expect(pa.counts.in_transit).toBe(1);
    expect(pa.successRate).toBe(50);
    expect(pa.lastUpdated).toBe("2026-12-05T00:00:00Z");
  });
  it("does not count in-progress or refused bookings as shipments", () => {
    const { couriers, bookingFailed } = summariseCouriers([
      row("steadfast", "booking"),
      row("steadfast", "failed"),
      row("steadfast", "delivered"),
    ]);
    expect(couriers[0]!.total).toBe(1);
    expect(bookingFailed).toBe(1);
  });
  it("gives null rates before anything has finished and lists unrecognised statuses", () => {
    const { couriers } = summariseCouriers([row("pathao", "pending"), row("pathao", "paid")]);
    expect(couriers[0]!.successRate).toBeNull();
    expect(couriers[0]!.otherStatuses).toEqual(["paid"]);
  });
  it("returns no couriers for no rows", () => {
    expect(summariseCouriers([]).couriers).toEqual([]);
  });
});
