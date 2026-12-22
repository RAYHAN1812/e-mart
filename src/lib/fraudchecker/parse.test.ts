import { describe, expect, it } from "vitest";
import { calculatedDeliveryRate, parseFraudChecker } from "./parse";

const full = {
  success: true,
  phone: "01712345678",
  total_parcels: 9,
  total_delivered: 8,
  total_cancelled: 1,
  delivery_rate: 88.89,
  risk_status: "Some Brand New Label",
  couriers: {
    Pathao: { total: 4, delivered: 4, cancelled: 0 },
    Steadfast: { total: 5, delivered: 4, cancelled: 1 },
  },
};

describe("parseFraudChecker", () => {
  it("reads the documented fields and keeps the rate and risk status exactly as returned", () => {
    expect(parseFraudChecker(full)).toEqual({
      phone: "01712345678",
      totalParcels: 9,
      totalDelivered: 8,
      totalCancelled: 1,
      deliveryRate: 88.89,
      riskStatus: "Some Brand New Label",
      couriers: [
        { name: "Pathao", total: 4, delivered: 4, cancelled: 0 },
        { name: "Steadfast", total: 5, delivered: 4, cancelled: 1 },
      ],
    });
  });
  it("reads the shape seen in production: mobile_number, total_cancel and apis", () => {
    const r = parseFraudChecker({
      mobile_number: "01712345678",
      total_parcels: 20,
      total_delivered: 16,
      total_cancel: 4,
      apis: { Pathao: { total: 12, delivered: 10, cancel: 2 }, CarryBee: {}, Paperfly: { total: 1 }, Steadfast: "x" },
    })!;
    expect(r).toMatchObject({ phone: "01712345678", totalParcels: 20, totalDelivered: 16, totalCancelled: 4 });
    expect(r.deliveryRate).toBeNull();
    expect(r.riskStatus).toBeNull();
    expect(r.couriers).toEqual([
      { name: "Pathao", total: 12, delivered: 10, cancelled: 2 },
      { name: "Paperfly", total: 1, delivered: null, cancelled: null },
    ]);
  });
  it("leaves missing or non-numeric values null instead of inventing them", () => {
    const r = parseFraudChecker({
      success: true,
      total_parcels: "7",
      total_delivered: "x",
      risk_status: "  ",
      couriers: { Pathao: { total: 2 }, Steadfast: "nope" },
    })!;
    expect(r.totalParcels).toBe(7);
    expect(r.totalDelivered).toBeNull();
    expect(r.totalCancelled).toBeNull();
    expect(r.deliveryRate).toBeNull();
    expect(r.riskStatus).toBeNull();
    expect(r.couriers).toEqual([{ name: "Pathao", total: 2, delivered: null, cancelled: null }]);
  });
  it("does not add returned-parcel fields or any undocumented field", () => {
    const r = parseFraudChecker({ ...full, total_returned: 5, extra: "x" })!;
    expect(Object.keys(r).sort()).toEqual(
      ["deliveryRate", "couriers", "phone", "riskStatus", "totalCancelled", "totalDelivered", "totalParcels"].sort(),
    );
  });
  it("rejects unsuccessful, empty and malformed bodies", () => {
    expect(parseFraudChecker({ ...full, success: false })).toBeNull();
    expect(parseFraudChecker({ success: true })).toBeNull();
    expect(parseFraudChecker(null)).toBeNull();
    expect(parseFraudChecker([full])).toBeNull();
    expect(parseFraudChecker("ok")).toBeNull();
  });
});

describe("delivery rate handling", () => {
  it("reads a percent string without rescaling it", () => {
    expect(parseFraudChecker({ ...full, delivery_rate: "88.89%" })?.deliveryRate).toBe(88.89);
    expect(parseFraudChecker({ ...full, delivery_rate: "50" })?.deliveryRate).toBe(50);
  });
  it("calculates a labelled rate from totals only when both are present and consistent", () => {
    expect(calculatedDeliveryRate({ totalParcels: 9, totalDelivered: 8 })).toBe(88.89);
    expect(calculatedDeliveryRate({ totalParcels: 0, totalDelivered: 0 })).toBeNull();
    expect(calculatedDeliveryRate({ totalParcels: null, totalDelivered: 3 })).toBeNull();
    expect(calculatedDeliveryRate({ totalParcels: 3, totalDelivered: 5 })).toBeNull();
  });
});
