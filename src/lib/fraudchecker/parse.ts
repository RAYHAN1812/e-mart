/**
 * FraudChecker.link response (GET /api/v1/qc/). Seen in production (field names and types only):
 * mobile_number, total_parcels, total_delivered, total_cancel and apis{Pathao, CarryBee, Paperfly, Steadfast: object}.
 * The documented names (phone, total_cancelled, delivery_rate, risk_status, couriers, success) are accepted too.
 * Anything else is ignored. A field that is missing or not a number stays null ("Not provided"); nothing is computed.
 */
export type FraudCheckerCourier = {
  name: string;
  total: number | null;
  delivered: number | null;
  cancelled: number | null;
};

export type FraudCheckerResult = {
  phone: string | null;
  totalParcels: number | null;
  totalDelivered: number | null;
  totalCancelled: number | null;
  /** As returned (88.89 means 88.89%). Never multiplied. */
  deliveryRate: number | null;
  /** Exactly the string the API returned. Not interpreted. */
  riskStatus: string | null;
  /** Every courier object in the answer, in the order returned. */
  couriers: FraudCheckerCourier[];
};

const num = (v: unknown): number | null => {
  // "88.89" and "88.89%" are both read as 88.89. Nothing is multiplied or rescaled.
  const n = typeof v === "string" && v.trim() !== "" ? Number(v.trim().replace(/%$/, "")) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const first = (o: Record<string, unknown>, keys: string[]): number | null => {
  for (const k of keys) {
    const n = num(o[k]);
    if (n != null) return n;
  }
  return null;
};

const courier = (name: string, v: unknown): FraudCheckerCourier | null => {
  if (!isObj(v)) return null;
  const c = {
    name: name.slice(0, 40),
    total: first(v, ["total", "total_parcels", "total_parcel", "parcels"]),
    delivered: first(v, ["delivered", "total_delivered", "success"]),
    cancelled: first(v, ["cancelled", "canceled", "cancel", "total_cancel", "total_cancelled"]),
  };
  return c.total == null && c.delivered == null && c.cancelled == null ? null : c;
};

/** Returns null when the body is not a recognisable answer. */
export function parseFraudChecker(body: unknown): FraudCheckerResult | null {
  if (!isObj(body) || body.success === false) return null;
  const risk = typeof body.risk_status === "string" && body.risk_status.trim() ? body.risk_status.trim() : null;
  const group = isObj(body.couriers) ? body.couriers : isObj(body.apis) ? body.apis : {};
  const phone =
    typeof body.phone === "string" ? body.phone : typeof body.mobile_number === "string" ? body.mobile_number : null;
  const r: FraudCheckerResult = {
    phone,
    totalParcels: num(body.total_parcels),
    totalDelivered: num(body.total_delivered),
    totalCancelled: first(body, ["total_cancelled", "total_cancel"]),
    deliveryRate: num(body.delivery_rate),
    riskStatus: risk ? risk.slice(0, 100) : null,
    couriers: Object.entries(group)
      .slice(0, 12)
      .map(([n, v]) => courier(n, v))
      .filter((c): c is FraudCheckerCourier => c != null),
  };
  const any =
    r.totalParcels != null ||
    r.totalDelivered != null ||
    r.totalCancelled != null ||
    r.deliveryRate != null ||
    r.riskStatus != null ||
    r.couriers.length > 0;
  return any ? r : null;
}

/**
 * Delivered share of FraudChecker's own totals, as a percent with two decimals. Only for display next to (never in
 * place of) the provider's own delivery_rate, and only when both totals exist and parcels > 0. Otherwise null.
 */
export function calculatedDeliveryRate(r: Pick<FraudCheckerResult, "totalParcels" | "totalDelivered">): number | null {
  const { totalParcels: t, totalDelivered: d } = r;
  if (t == null || d == null || t <= 0 || d < 0 || d > t) return null;
  return Math.round((d / t) * 10000) / 100;
}
