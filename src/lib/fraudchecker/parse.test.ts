import { describe, expect, it } from "vitest";
import { parseFraudChecker } from "./parse";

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
      pathao: { total: 4, delivered: 4, cancelled: 0 },
      steadfast: { total: 5, delivered: 4, cancelled: 1 },
    });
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
    expect(r.pathao).toEqual({ total: 2, delivered: null, cancelled: null });
    expect(r.steadfast).toBeNull();
  });
  it("does not add returned-parcel fields or any undocumented field", () => {
    const r = parseFraudChecker({ ...full, total_returned: 5, extra: "x" })!;
    expect(Object.keys(r).sort()).toEqual(
      [
        "deliveryRate",
        "pathao",
        "phone",
        "riskStatus",
        "steadfast",
        "totalCancelled",
        "totalDelivered",
        "totalParcels",
      ].sort(),
    );
  });
  it("rejects unsuccessful, empty and malformed bodies", () => {
    expect(parseFraudChecker({ ...full, success: false })).toBeNull();
    expect(parseFraudChecker({ success: "true", total_parcels: 1 })).toBeNull();
    expect(parseFraudChecker({ success: true })).toBeNull();
    expect(parseFraudChecker(null)).toBeNull();
    expect(parseFraudChecker([full])).toBeNull();
    expect(parseFraudChecker("ok")).toBeNull();
  });
});
