"use client";
import { useState } from "react";
import { formatBDT } from "@/lib/money";

export type DailyPoint = { day: string; orders: number; revenue: number | null };

// Single series, so no legend. Bar colour validated with the dataviz palette checks
// (lightness band, chroma floor, 3:1 against the card surface).
const BAR = "#0A8F84";
const dayLabel = (d: string) =>
  new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Daily bars for one measure (revenue when the viewer may see money, otherwise orders), with hover and a table view. */
export function DailyChart({ series, measure }: { series: DailyPoint[]; measure: "revenue" | "orders" }) {
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const values = series.map((p) => (measure === "revenue" ? (p.revenue ?? 0) : p.orders));
  const max = Math.max(...values, 1);
  const fmt = (v: number) => (measure === "revenue" ? formatBDT(v) : `${v} ${v === 1 ? "order" : "orders"}`);
  const W = 640;
  const H = 180;
  const slot = W / series.length;
  const bar = Math.min(24, slot - 2);
  const peak = values.indexOf(Math.max(...values));

  return (
    <div>
      <div className="mb-2 flex justify-end">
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
              <th className="py-1 font-normal">Day</th>
              <th className="py-1 text-right font-normal">Orders</th>
              {measure === "revenue" ? <th className="py-1 text-right font-normal">Revenue</th> : null}
            </tr>
          </thead>
          <tbody className="tabular divide-y">
            {series.map((p) => (
              <tr key={p.day}>
                <td className="py-1">{dayLabel(p.day)}</td>
                <td className="py-1 text-right">{p.orders}</td>
                {measure === "revenue" ? <td className="py-1 text-right">{formatBDT(p.revenue ?? 0)}</td> : null}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${W} ${H + 22}`}
            className="w-full"
            role="img"
            aria-label={`Daily ${measure} for the last ${series.length} days. Use Show table for values.`}
            onMouseLeave={() => setHover(null)}
          >
            {[0.5, 1].map((f) => (
              <line
                key={f}
                x1={0}
                x2={W}
                y1={H - H * f * 0.9}
                y2={H - H * f * 0.9}
                stroke="var(--border)"
                strokeDasharray="2 4"
              />
            ))}
            <line x1={0} x2={W} y1={H} y2={H} stroke="var(--input)" />
            {series.map((p, i) => {
              const h = (values[i] / max) * H * 0.9;
              const x = i * slot + (slot - bar) / 2;
              const r = Math.min(4, h);
              return (
                <g
                  key={p.day}
                  onMouseEnter={() => setHover(i)}
                  onFocus={() => setHover(i)}
                  tabIndex={0}
                  aria-label={`${dayLabel(p.day)}: ${fmt(values[i])}`}
                  className="outline-none"
                >
                  <rect x={i * slot} y={0} width={slot} height={H} fill="transparent" />
                  {h > 0 ? (
                    <path
                      d={`M${x},${H} V${H - h + r} q0,-${r} ${r},-${r} h${bar - 2 * r} q${r},0 ${r},${r} V${H} Z`}
                      fill={BAR}
                      opacity={hover === null || hover === i ? 1 : 0.45}
                    />
                  ) : null}
                  {i % Math.ceil(series.length / 7) === 0 || i === series.length - 1 ? (
                    <text
                      x={i * slot + slot / 2}
                      y={H + 16}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--muted-foreground)"
                    >
                      {dayLabel(p.day)}
                    </text>
                  ) : null}
                  {i === peak && values[i] > 0 && hover === null ? (
                    <text
                      x={i * slot + slot / 2}
                      y={H - h - 6}
                      textAnchor="middle"
                      fontSize="11"
                      fill="var(--foreground)"
                    >
                      {fmt(values[i])}
                    </text>
                  ) : null}
                </g>
              );
            })}
          </svg>
          {hover !== null ? (
            <div
              className="pointer-events-none absolute top-0 rounded-md border bg-card px-2.5 py-1.5 text-xs shadow-md"
              style={{
                left: `${((hover + 0.5) / series.length) * 100}%`,
                transform: `translateX(${hover > series.length / 2 ? "-100%" : "0"})`,
              }}
            >
              <p className="font-medium">{dayLabel(series[hover].day)}</p>
              <p className="tabular">
                {series[hover].orders} {series[hover].orders === 1 ? "order" : "orders"}
              </p>
              {measure === "revenue" ? <p className="tabular">{formatBDT(series[hover].revenue ?? 0)}</p> : null}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
}
