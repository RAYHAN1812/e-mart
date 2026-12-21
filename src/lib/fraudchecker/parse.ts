/**
 * FraudChecker.link response (GET /api/v1/qc/), documented fields only:
 * success, phone, total_parcels, total_delivered, total_cancelled, delivery_rate, risk_status,
 * couriers.Pathao and couriers.Steadfast with total, delivered, cancelled.
 * Anything else in the response is ignored. A field that is missing or not a number stays null ("Not provided").
 */
export type FraudCheckerCourier = { total: number | null; delivered: number | null; cancelled: number | null };

export type FraudCheckerResult = {
  phone: string | null;
  totalParcels: number | null;
  totalDelivered: number | null;
  totalCancelled: number | null;
  /** As returned (88.89 means 88.89%). Never multiplied. */
  deliveryRate: number | null;
  /** Exactly the string the API returned. Not interpreted. */
  riskStatus: string | null;
  pathao: FraudCheckerCourier | null;
  steadfast: FraudCheckerCourier | null;
};

const num = (v: unknown): number | null => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const courier = (v: unknown): FraudCheckerCourier | null => {
  if (!isObj(v)) return null;
  const c = { total: num(v.total), delivered: num(v.delivered), cancelled: num(v.cancelled) };
  return c.total == null && c.delivered == null && c.cancelled == null ? null : c;
};

/** Returns null when the body is not a successful, recognisable answer. */
export function parseFraudChecker(body: unknown): FraudCheckerResult | null {
  if (!isObj(body) || body.success !== true) return null;
  const risk = typeof body.risk_status === "string" && body.risk_status.trim() ? body.risk_status.trim() : null;
  const couriers = isObj(body.couriers) ? body.couriers : {};
  const r: FraudCheckerResult = {
    phone: typeof body.phone === "string" ? body.phone : null,
    totalParcels: num(body.total_parcels),
    totalDelivered: num(body.total_delivered),
    totalCancelled: num(body.total_cancelled),
    deliveryRate: num(body.delivery_rate),
    riskStatus: risk ? risk.slice(0, 100) : null,
    pathao: courier(couriers.Pathao),
    steadfast: courier(couriers.Steadfast),
  };
  const any =
    r.totalParcels != null ||
    r.totalDelivered != null ||
    r.totalCancelled != null ||
    r.deliveryRate != null ||
    r.riskStatus != null ||
    r.pathao != null ||
    r.steadfast != null;
  return any ? r : null;
}
