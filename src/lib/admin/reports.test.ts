import { describe, expect, it } from "vitest";
import {
  chartPoints,
  periodText,
  plainTaka,
  readPeriod,
  reportFigures,
  shiftDay,
  statusGroups,
  timeSpan,
  type ReportDay,
  type ReportSummary,
} from "./reports";
import { orderStatuses } from "@/lib/order-status";

const today = "2026-12-23";

describe("readPeriod", () => {
  const span = (q: Parameters<typeof readPeriod>[0]) => {
    const p = readPeriod(q, today);
    return [p.from, p.to];
  };
  it("counts today as one of the days", () => {
    expect(span({ range: "today" })).toEqual([today, today]);
    expect(span({ range: "7" })).toEqual(["2026-12-17", today]);
    expect(span({})).toEqual(["2026-11-24", today]);
    expect(span({ range: "forever" })).toEqual(["2026-11-24", today]);
  });
  it("knows calendar months and years, also in January", () => {
    expect(span({ range: "month" })).toEqual(["2026-12-01", today]);
    expect(span({ range: "last-month" })).toEqual(["2026-11-01", "2026-11-30"]);
    expect(span({ range: "year" })).toEqual(["2026-01-01", today]);
    const january = readPeriod({ range: "last-month" }, "2027-01-05");
    expect([january.from, january.to]).toEqual(["2026-12-01", "2026-12-31"]);
  });
  it("accepts two dates in any order, and never the future or a date that doesn't exist", () => {
    expect(span({ from: "2026-03-01", to: "2026-03-10" })).toEqual(["2026-03-01", "2026-03-10"]);
    expect(span({ from: "2026-03-10", to: "2026-03-01" })).toEqual(["2026-03-01", "2026-03-10"]);
    expect(span({ from: "2026-12-20" })).toEqual(["2026-12-20", today]);
    expect(span({ from: "2027-05-01", to: "2027-06-01" })).toEqual([today, today]);
    expect(readPeriod({ from: "2026-02-30", to: "x" }, today).preset).toBe("30");
  });
  it("shortens a period the database would refuse, and says so", () => {
    const p = readPeriod({ from: "2020-01-01", to: today }, today);
    expect(p).toMatchObject({ from: shiftDay(today, -731), to: today, shortened: true });
  });
  it("is written the short way", () => {
    expect(periodText({ from: "2026-03-03", to: "2026-03-03" })).toBe("3 March 2026");
    expect(periodText({ from: "2026-03-01", to: "2026-03-31" })).toBe("1 to 31 March 2026");
    expect(periodText({ from: "2026-02-27", to: "2026-03-02" })).toBe("27 February to 2 March 2026");
    expect(periodText({ from: "2025-12-31", to: "2026-01-02" })).toBe("31 December 2025 to 2 January 2026");
  });
});

const summary = (statuses: ReportSummary["statuses"], refunded = 0): ReportSummary => ({
  statuses,
  refunded,
  delivery_charges: 0,
  methods: [],
  days: [],
  speed: { confirm_hours: null, arrived: 0, in_time: 0, days_to_arrive: null },
  zones: [],
  unfinished: { open: 0, open_value: 0, recovered: 0, dismissed: 0 },
  checks: null,
});

describe("reportFigures", () => {
  it("puts every order status in exactly one group", () => {
    expect(statusGroups.flatMap((g) => g.statuses).sort()).toEqual([...orderStatuses].sort());
  });
  it("leaves lost orders out of sales, and refunds out of revenue", () => {
    const f = reportFigures(
      summary(
        {
          pending: { orders: 1, value: 1000 },
          shipped: { orders: 1, value: 2000 },
          delivered: { orders: 2, value: 7001 },
          cancelled: { orders: 5, value: 90000 },
          returned: { orders: 1, value: 4000 },
          refunded: { orders: 1, value: 5000 },
        },
        501,
      ),
    );
    expect(f.all).toEqual({ orders: 11, value: 109001 });
    expect(f.sales).toEqual({ orders: 4, value: 10001 });
    expect(f.revenue).toBe(6500);
    expect(f.average).toBe(2500);
    expect(f.groups.reduce((n, g) => n + g.orders, 0)).toBe(11);
    expect(f.groups.reduce((n, g) => n + g.value, 0)).toBe(109001);
  });
  it("has no average without orders", () => {
    expect(reportFigures(summary({ cancelled: { orders: 1, value: 100 } })).average).toBeNull();
  });
});

describe("chartPoints", () => {
  const days = (n: number, from = "2026-01-30"): ReportDay[] =>
    Array.from({ length: n }, (_, i) => ({ day: shiftDay(from, i), orders: 1, sales: 100, delivered: 0 }));
  it("keeps days, then takes seven at a time, then months, without losing an order", () => {
    for (const [n, unit, bars] of [
      [1, "Day", 1],
      [45, "Day", 45],
      [46, "Week", 7],
      [200, "Week", 29],
      [366, "Month", 13],
    ] as const) {
      const c = chartPoints(days(n));
      expect([c.unit, c.points.length], `${n} days`).toEqual([unit, bars]);
      expect(c.points.reduce((t, p) => t + p.orders, 0)).toBe(n);
      expect(c.points.reduce((t, p) => t + p.sales, 0)).toBe(n * 100);
    }
  });
  it("names each bar", () => {
    expect(chartPoints(days(2)).points.map((p) => p.label)).toEqual(["30 Jan", "31 Jan"]);
    expect(chartPoints(days(50)).points.at(0)!.label).toBe("30 Jan to 5 Feb");
    expect(chartPoints(days(50)).points.at(-1)!.label).toBe("20 Mar");
    expect(
      chartPoints(days(300))
        .points.slice(0, 2)
        .map((p) => p.label),
    ).toEqual(["Jan 2026", "Feb 2026"]);
  });
});

it("writes times and money for people and for spreadsheets", () => {
  expect([null, 0.001, 0.5, 1, 3.55, 47.9, 49.2].map(timeSpan)).toEqual([
    "–",
    "1 minute",
    "30 minutes",
    "1 hour",
    "3.6 hours",
    "47.9 hours",
    "2.1 days",
  ]);
  expect([12550, 12500, 0, null].map(plainTaka)).toEqual(["125.50", "125", "0", ""]);
});
