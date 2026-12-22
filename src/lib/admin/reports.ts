import { bnDate, countOf } from "@/lib/bn";
import type { OrderStatus } from "@/lib/order-status";

/**
 * Pure helpers for the Reports page and its CSV files. The figures themselves are added up in the database
 * (report_summary, report_products, report_couriers), so the page, the files and the dashboard always agree.
 */

type Amount = { orders: number; value: number };
export type ReportDay = { day: string; orders: number; sales: number; delivered: number };
export type ReportSummary = {
  statuses: Partial<Record<OrderStatus, Amount>>;
  delivery_charges: number;
  refunded: number;
  methods: { method: string; orders: number; sales: number }[];
  days: ReportDay[];
  speed: { confirm_hours: number | null; arrived: number; in_time: number; days_to_arrive: number | null };
  zones: {
    name: string;
    orders: number;
    delivered: number;
    returned: number;
    arrived: number;
    in_time: number;
    days_to_arrive: number | null;
  }[];
  unfinished: { open: number; open_value: number; recovered: number; dismissed: number };
  checks: null | {
    passed: number;
    waiting: number;
    approved: number;
    rejected: number;
    steadfast_down: number;
    fraudchecker_down: number;
    results: Partial<Record<"pass" | "hold", { orders: number; delivered: number; lost: number }>>;
  };
};
export type ReportProduct = {
  id: string | null;
  name: string;
  slug: string | null;
  status: "active" | "draft" | "archived" | "deleted";
  orders: number;
  pieces: number;
  sales: number;
  delivered: number;
  revenue: number;
  cancelled: number;
  returned: number;
  place: number;
};
export type ReportProducts = { total: number; unsold: number; rows: ReportProduct[] };

/** The database answers this when a report function isn't there yet, so the page can say what to do. */
export const needsUpdate = (error: { code?: string } | null | undefined) => error?.code === "PGRST202";

// Bangladesh has no summer time, so whole days can be counted as dates.
const DAY = 86_400_000;
const isDay = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && shiftDay(v, 0) === v;
export const shiftDay = (day: string, by: number) => new Date(Date.parse(day) + by * DAY).toISOString().slice(0, 10);
export const dhakaToday = (now = new Date()) => now.toLocaleDateString("en-CA", { timeZone: "Asia/Dhaka" });

/** The database refuses longer periods, so one click can't add up the whole history day by day. */
export const MAX_SPAN = 731;

export const presets = {
  today: "Today",
  "7": "7 days",
  "30": "30 days",
  "90": "90 days",
  month: "This month",
  "last-month": "Last month",
  year: "This year",
} as const;
export type Preset = keyof typeof presets;

export type Period = { from: string; to: string; preset: Preset | null; shortened: boolean };

/** The period asked for in the address: two dates, or one of the presets. Anything else becomes the last 30 days. */
export function readPeriod(q: { range?: unknown; from?: unknown; to?: unknown }, today: string = dhakaToday()): Period {
  if (isDay(q.from) || isDay(q.to)) {
    const a = isDay(q.from) ? q.from : (q.to as string);
    const b = isDay(q.to) ? q.to : today;
    const last = a > b ? a : b;
    const to = last > today ? today : last;
    const first = a > b ? b : a;
    const wanted = first > to ? to : first;
    const earliest = shiftDay(to, -MAX_SPAN);
    return { from: wanted < earliest ? earliest : wanted, to, preset: null, shortened: wanted < earliest };
  }
  const preset = typeof q.range === "string" && q.range in presets ? (q.range as Preset) : "30";
  const month = `${today.slice(0, 8)}01`;
  const span = {
    today: [today, today],
    month: [month, today],
    "last-month": [`${shiftDay(month, -1).slice(0, 8)}01`, shiftDay(month, -1)],
    year: [`${today.slice(0, 5)}01-01`, today],
    "7": [shiftDay(today, -6), today],
    "30": [shiftDay(today, -29), today],
    "90": [shiftDay(today, -89), today],
  }[preset];
  return { from: span[0], to: span[1], preset, shortened: false };
}

/** "3 March 2026" or "1 to 31 March 2026" or "1 December 2025 to 2 January 2026". */
export function periodText({ from, to }: { from: string; to: string }) {
  if (from === to) return bnDate(from);
  const start = { day: "numeric" } as const;
  if (from.slice(0, 7) === to.slice(0, 7)) return `${Number(from.slice(8))} to ${bnDate(to)}`;
  if (from.slice(0, 4) === to.slice(0, 4)) return `${bnDate(from, { ...start, year: undefined })} to ${bnDate(to)}`;
  return `${bnDate(from)} to ${bnDate(to)}`;
}

/** The six groups an order can be in. Every status is in exactly one, so they add up to all orders.
 *  The colours, in this order, were checked for colour-blind readers; a group keeps its colour on every screen. */
export const statusGroups = [
  { key: "pending", label: "Pending", color: "#D97706", statuses: ["pending"] },
  { key: "confirmed", label: "Confirmed", color: "#0891B2", statuses: ["confirmed"] },
  {
    key: "on_the_way",
    label: "Packed or on the way",
    color: "#1D4ED8",
    statuses: ["processing", "packed", "shipped", "out_for_delivery"],
  },
  { key: "delivered", label: "Delivered", color: "#0D9488", statuses: ["delivered"] },
  { key: "returned", label: "Returned or refunded", color: "#7C3AED", statuses: ["returned", "refunded"] },
  { key: "cancelled", label: "Cancelled", color: "#E11D48", statuses: ["cancelled"] },
] as const satisfies { key: string; label: string; color: string; statuses: OrderStatus[] }[];
export type StatusGroupKey = (typeof statusGroups)[number]["key"];

const LOST: OrderStatus[] = ["cancelled", "returned", "refunded"];

/** Sales, revenue and the average order, all from the same groups. Money is in paisa. */
export function reportFigures(s: ReportSummary) {
  const add = (statuses: OrderStatus[]): Amount =>
    statuses.reduce(
      (sum, k) => ({
        orders: sum.orders + (s.statuses[k]?.orders ?? 0),
        value: sum.value + (s.statuses[k]?.value ?? 0),
      }),
      { orders: 0, value: 0 },
    );
  const groups = statusGroups.map(({ statuses, ...g }) => ({ ...g, ...add([...statuses]) }));
  const all = add(Object.keys(s.statuses) as OrderStatus[]);
  const lost = add(LOST);
  const sales = { orders: all.orders - lost.orders, value: all.value - lost.value };
  const delivered = add(["delivered"]);
  return {
    groups,
    all,
    sales,
    delivered,
    /** Delivered orders, less what was paid back on them. */
    revenue: delivered.value - s.refunded,
    average: sales.orders ? Math.round(sales.value / sales.orders) : null,
  };
}

export type ChartPoint = { day: string; label: string; orders: number; sales: number };

const short = (day: string) => bnDate(day, { month: "short", year: undefined });

/** Days for a short period, seven days at a time for a longer one, months after that, so bars stay readable. */
export function chartPoints(days: ReportDay[]): { unit: "Day" | "Week" | "Month"; points: ChartPoint[] } {
  const unit = days.length <= 45 ? "Day" : days.length <= 200 ? "Week" : "Month";
  const points: ChartPoint[] = [];
  days.forEach((d, i) => {
    const starts = unit === "Day" || (unit === "Week" ? i % 7 === 0 : i === 0 || d.day.endsWith("-01"));
    if (starts) points.push({ day: d.day, label: "", orders: 0, sales: 0 });
    const p = points[points.length - 1];
    p.orders += d.orders;
    p.sales += d.sales;
    p.label =
      unit === "Month"
        ? bnDate(d.day, { day: undefined, month: "short" })
        : p.day === d.day
          ? short(d.day)
          : `${short(p.day)} to ${short(d.day)}`;
  });
  return { unit, points };
}

/** "25 minutes", "3.5 hours", "2.1 days". */
export function timeSpan(hours: number | null) {
  if (hours == null) return "–";
  if (hours < 1) return countOf(Math.max(1, Math.round(hours * 60)), "minute");
  const [n, unit] = hours < 48 ? [hours, "hour"] : [hours / 24, "day"];
  return countOf(Math.round(n * 10) / 10, unit);
}

/** "12%", or a dash when there is nothing to compare with. */
export const share = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–");

/** Paisa as plain taka for a spreadsheet: 12550 → 125.50, 12500 → 125. */
export const plainTaka = (paisa: number | null | undefined) =>
  paisa == null ? "" : (paisa / 100).toFixed(2).replace(/\.00$/, "");

export const productSorts = {
  sales: "Highest sales",
  pieces: "Most sold",
  delivered: "Most delivered",
  returned: "Most returned",
  least: "Least sold",
} as const;
export type ProductSort = keyof typeof productSorts;
export const readSort = (v: unknown): ProductSort =>
  typeof v === "string" && Object.hasOwn(productSorts, v) ? (v as ProductSort) : "sales";
