/**
 * Courier shipment statistics from our own shipment records (the shipments table, kept current by courier webhooks
 * and "Check status"). Pure functions: the dashboard never calls a courier API to build these numbers.
 *
 * Each courier has its own status vocabulary, so statuses are mapped per courier into shared groups. A status we
 * don't recognise lands in "other" and is shown as such rather than being guessed into delivered or returned.
 */
export type StatusGroup =
  "pending" | "in_transit" | "out_for_delivery" | "hold" | "delivered" | "returned" | "cancelled" | "failed" | "other";

export const GROUP_ORDER: StatusGroup[] = [
  "delivered",
  "returned",
  "cancelled",
  "failed",
  "pending",
  "in_transit",
  "out_for_delivery",
  "hold",
  "other",
];

export const GROUP_LABEL: Record<StatusGroup, string> = {
  delivered: "Delivered",
  returned: "Returned",
  cancelled: "Cancelled",
  failed: "Delivery failed",
  pending: "Pending",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  hold: "On hold",
  other: "Other status",
};

const names: Record<string, string> = { steadfast: "Steadfast", pathao: "Pathao", redx: "RedX", manual: "Manual" };
export const courierName = (c: string) => names[c] ?? c.charAt(0).toUpperCase() + c.slice(1);

/** Final outcomes. Success rate and return rate are measured against these only. */
export const FINISHED: StatusGroup[] = ["delivered", "returned", "cancelled", "failed"];

const slug = (s: string) =>
  s
    .toLowerCase()
    .trim()
    .replace(/^order[._]/, "")
    .replace(/[\s_.]+/g, "-");

/** Steadfast: in_review, pending, hold, delivered, partial_delivered, cancelled and the *_approval_pending variants. */
function steadfastGroup(s: string): StatusGroup {
  switch (s) {
    case "delivered":
    case "partial-delivered":
      return "delivered";
    case "cancelled":
      return "cancelled";
    case "hold":
      return "hold";
    // Approval-pending states are not final yet.
    case "in-review":
    case "pending":
    case "booked":
    case "delivered-approval-pending":
    case "partial-delivered-approval-pending":
    case "cancelled-approval-pending":
    case "unknown-approval-pending":
      return "pending";
    default:
      return "other";
  }
}

/** Pathao webhook event slugs, e.g. order.in-transit, order.delivered, order.returned. */
function pathaoGroup(s: string): StatusGroup {
  if (s === "delivered" || s === "partial-delivery" || s === "partial-delivered") return "delivered";
  if (s === "returned" || s === "return" || s.startsWith("return-") || s === "paid-return") return "returned";
  if (s === "pickup-cancelled" || s === "cancelled" || s === "cancel") return "cancelled";
  if (s === "delivery-failed" || s === "pickup-failed") return "failed";
  if (s === "on-hold" || s === "hold") return "hold";
  if (s === "assigned-for-delivery" || s === "out-for-delivery") return "out_for_delivery";
  if (
    s === "in-transit" ||
    s === "at-the-sorting-hub" ||
    s === "received-at-last-mile-hub" ||
    s === "picked" ||
    s === "picked-up"
  )
    return "in_transit";
  if (
    s === "pending" ||
    s === "created" ||
    s === "updated" ||
    s === "booked" ||
    s === "pickup-requested" ||
    s === "assigned-for-pickup"
  )
    return "pending";
  return "other";
}

export function groupStatus(courier: string, status: string): StatusGroup {
  const s = slug(status);
  if (courier === "steadfast") return steadfastGroup(s);
  if (courier === "pathao") return pathaoGroup(s);
  return "other";
}

/** Rows that are bookings in progress or bookings the courier refused are not shipments. */
export const isBookedShipment = (status: string) => status !== "booking" && status !== "failed";

/** One row of report_couriers: all parcels of one courier with the same saved status. */
export type CourierRow = {
  courier: string;
  status: string;
  parcels: number;
  cod_value: number;
  last_update: string | null;
  /** Delivered parcels with a known arrival time, and the hours they took together. */
  timed: number;
  delivery_hours: number;
};

export type CourierSummary = {
  courier: string;
  total: number;
  counts: Record<StatusGroup, number>;
  /** delivered ÷ finished shipments, whole percent; null until something has finished. */
  successRate: number | null;
  /** (returned + cancelled) ÷ finished shipments, whole percent. */
  returnRate: number | null;
  finished: number;
  codValue: number;
  /** From booking to arrival, on average; null until a delivered parcel has both times. */
  deliveryHours: number | null;
  /** Latest sync or status change we saved for this courier. */
  lastUpdated: string | null;
  /** The exact saved statuses behind "other", so nothing is hidden. */
  otherStatuses: string[];
};

const emptyCounts = (): Record<StatusGroup, number> =>
  Object.fromEntries(GROUP_ORDER.map((g) => [g, 0])) as Record<StatusGroup, number>;

const pct = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 100) : null);

export function summariseCouriers(rows: CourierRow[]): { couriers: CourierSummary[]; bookingFailed: number } {
  const map = new Map<string, CourierSummary & { timed: number; hours: number }>();
  let bookingFailed = 0;
  for (const r of rows) {
    if (r.status === "failed") {
      bookingFailed += r.parcels;
      continue;
    }
    if (!isBookedShipment(r.status)) continue;
    const c = map.get(r.courier) ?? {
      courier: r.courier,
      total: 0,
      counts: emptyCounts(),
      successRate: null,
      returnRate: null,
      finished: 0,
      codValue: 0,
      deliveryHours: null,
      lastUpdated: null,
      otherStatuses: [],
      timed: 0,
      hours: 0,
    };
    const g = groupStatus(r.courier, r.status);
    c.total += r.parcels;
    c.counts[g] += r.parcels;
    c.codValue += r.cod_value;
    c.timed += r.timed;
    c.hours += r.delivery_hours;
    if (g === "other" && !c.otherStatuses.includes(r.status)) c.otherStatuses.push(r.status);
    if (r.last_update && (!c.lastUpdated || r.last_update > c.lastUpdated)) c.lastUpdated = r.last_update;
    map.set(r.courier, c);
  }
  const couriers = [...map.values()].map(({ timed, hours, ...c }) => {
    const finished = FINISHED.reduce((n, g) => n + c.counts[g], 0);
    return {
      ...c,
      finished,
      deliveryHours: timed ? hours / timed : null,
      successRate: pct(c.counts.delivered, finished),
      returnRate: pct(c.counts.returned + c.counts.cancelled, finished),
    };
  });
  couriers.sort((a, b) => b.total - a.total || a.courier.localeCompare(b.courier));
  return { couriers, bookingFailed };
}
