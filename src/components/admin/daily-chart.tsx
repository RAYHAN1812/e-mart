"use client";
import { useState } from "react";
import type { ChartPoint } from "@/lib/admin/reports";
import { bnNum, countOf } from "@/lib/bn";
import { formatBDT } from "@/lib/money";

// Single series, so no legend. Bar colour validated with the dataviz palette checks
// (lightness band, chroma floor, 3:1 against the card surface).
const BAR = "#0A8F84";

/** Bars for one measure over time (days, weeks or months), with hover, keyboard focus and a table view. */
export function DailyChart({
  title,
  points,
  unit,
  measure,
}: {
  title: string;
  points: ChartPoint[];
  unit: "Day" | "Week" | "Month";
  measure: "sales" | "orders";
}) {
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const values = points.map((p) => p[measure]);
  const max = Math.max(...values, 1);
  const peak = values.indexOf(max);
  const text = (v: number) => (measure === "sales" ? formatBDT(v) : countOf(v, "order"));
  const last = points.length - 1;
  const step = Math.ceil(points.length / 5);
  const middle = (i: number) => ((i + 0.5) / points.length) * 100;
  /** Text above or below a bar stays inside the chart: it starts at the left edge and ends at the right one. */
  const place = (at: number) => ({
    left: `${at}%`,
    transform: `translateX(${at < 12 ? "0" : at > 88 ? "-100%" : "-50%"})`,
  });

  return (
    <div>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 className="font-semibold">{title}</h2>
        <button
          type="button"
          onClick={() => setTable((t) => !t)}
          className="text-xs text-muted-foreground hover:text-foreground"
          aria-pressed={table}
        >
          {table ? "Show chart" : "Show table"}
        </button>
      </div>
      {table ? (
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-muted-foreground">
              <th className="py-1 font-normal">{unit}</th>
              <th className="py-1 text-right font-normal">Orders</th>
              {measure === "sales" ? <th className="py-1 text-right font-normal">Sales</th> : null}
            </tr>
          </thead>
          <tbody className="tabular divide-y">
            {points.map((p) => (
              <tr key={p.day}>
                <td className="py-1">{p.label}</td>
                <td className="py-1 text-right">{bnNum(p.orders)}</td>
                {measure === "sales" ? <td className="py-1 text-right">{formatBDT(p.sales)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative" role="group" aria-label={`${title}. Show table lists every value.`}>
          <div className="relative flex h-44 border-b border-input" onMouseLeave={() => setActive(null)}>
            {[45, 90].map((at) => (
              <span
                key={at}
                aria-hidden="true"
                className="absolute inset-x-0 border-t border-dashed"
                style={{ bottom: `${at}%` }}
              />
            ))}
            {points.map((p, i) => (
              <div
                key={p.day}
                role="img"
                tabIndex={0}
                aria-label={`${p.label}: ${text(values[i])}`}
                onMouseEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className="relative flex h-full min-w-0 flex-1 items-end justify-center px-px -outline-offset-2"
              >
                {values[i] > 0 ? (
                  <span
                    className="block min-h-0.5 w-full max-w-6 rounded-t"
                    style={{
                      height: `${(values[i] / max) * 90}%`,
                      background: BAR,
                      opacity: active === null || active === i ? 1 : 0.45,
                    }}
                  />
                ) : null}
              </div>
            ))}
            {active === null && values[peak] > 0 ? (
              <span
                aria-hidden="true"
                className="tabular pointer-events-none absolute text-[11px] leading-none whitespace-nowrap"
                style={{ bottom: "92%", ...place(middle(peak)) }}
              >
                {text(values[peak])}
              </span>
            ) : null}
          </div>
          <div className="relative mt-1.5 h-4 text-[11px] text-muted-foreground" aria-hidden="true">
            {points.map((p, i) =>
              i === last || (i % step === 0 && last - i >= step * 0.6) ? (
                <span key={p.day} className="absolute whitespace-nowrap" style={place(middle(i))}>
                  {p.label.split(" to ")[0]}
                </span>
              ) : null,
            )}
          </div>
          {active !== null ? (
            <div
              className="pointer-events-none absolute top-0 z-10 rounded-md border bg-card px-2.5 py-1.5 text-xs whitespace-nowrap shadow-md"
              style={{ left: `${middle(active)}%`, transform: `translateX(${active > last / 2 ? "-100%" : "0"})` }}
            >
              <p className="font-medium">{points[active].label}</p>
              <p className="tabular">{countOf(points[active].orders, "order")}</p>
              {measure === "sales" ? <p className="tabular">{formatBDT(points[active].sales)}</p> : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
