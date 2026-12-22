import { describe, expect, it } from "vitest";
import { groupStatus, summariseCouriers, type CourierRow } from "./stats";

const row = (courier: string, status: string, over: Partial<CourierRow> = {}): CourierRow => ({
  courier,
  status,
  parcels: 1,
  cod_value: 10000,
  last_update: "2026-12-02T00:00:00Z",
  timed: 0,
  delivery_hours: 0,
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
      row("steadfast", "delivered", { parcels: 2, cod_value: 20000, timed: 1, delivery_hours: 30 }),
      row("steadfast", "partial_delivered", { timed: 1, delivery_hours: 60 }),
      row("steadfast", "cancelled", { parcels: 2, cod_value: 20000 }),
      row("steadfast", "pending"),
      row("pathao", "returned"),
      row("pathao", "in-transit"),
      row("pathao", "delivered", { last_update: "2026-12-05T00:00:00Z" }),
    ]);
    const sf = couriers.find((c) => c.courier === "steadfast")!;
    expect(sf.total).toBe(6);
    expect(sf.counts.delivered).toBe(3);
    expect(sf.finished).toBe(5);
    expect(sf.successRate).toBe(60);
    expect(sf.returnRate).toBe(40);
    expect(sf.codValue).toBe(60000);
    expect(sf.deliveryHours).toBe(45);
    const pa = couriers.find((c) => c.courier === "pathao")!;
    expect(pa.counts.in_transit).toBe(1);
    expect(pa.successRate).toBe(50);
    expect(pa.deliveryHours).toBeNull();
    expect(pa.lastUpdated).toBe("2026-12-05T00:00:00Z");
  });
  it("does not count in-progress or refused bookings as shipments", () => {
    const { couriers, bookingFailed } = summariseCouriers([
      row("steadfast", "booking"),
      row("steadfast", "failed", { parcels: 3 }),
      row("steadfast", "delivered"),
    ]);
    expect(couriers[0]!.total).toBe(1);
    expect(bookingFailed).toBe(3);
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
