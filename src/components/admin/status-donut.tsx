import { bnNum } from "@/lib/bn";

export type Slice = { label: string; value: number; color: string };

/** Order status share as an SVG donut with a legend. Colours are fixed per status, never decorative. */
export function StatusDonut({ slices }: { slices: Slice[] }) {
  const total = slices.reduce((n, s) => n + s.value, 0);
  if (!total) return <p className="py-8 text-center text-sm text-muted-foreground">No orders yet.</p>;
  const r = 52;
  const c = 2 * Math.PI * r;
  const shown = slices.filter((s) => s.value > 0);
  const starts = shown.map((_, i) => shown.slice(0, i).reduce((n, s) => n + (s.value / total) * c, 0));
  return (
    <div className="flex flex-wrap items-center gap-6">
      <div className="relative size-36 shrink-0">
        <svg viewBox="0 0 140 140" className="size-full -rotate-90" role="img" aria-label="Orders by status">
          <circle cx="70" cy="70" r={r} fill="none" stroke="currentColor" strokeWidth="18" className="text-secondary" />
          {shown.map((s, i) => {
            const len = (s.value / total) * c;
            return (
              <circle
                key={s.label}
                cx="70"
                cy="70"
                r={r}
                fill="none"
                stroke={s.color}
                strokeWidth="18"
                strokeDasharray={`${len} ${c - len}`}
                strokeDashoffset={-starts[i]!}
              />
            );
          })}
        </svg>
        <span className="absolute inset-0 grid place-content-center text-center">
          <span className="tabular text-xl font-semibold">{bnNum(total)}</span>
          <span className="text-[11px] text-muted-foreground">orders</span>
        </span>
      </div>
      <ul className="space-y-1.5 text-sm">
        {slices.map((s) => (
          <li key={s.label} className="flex flex-wrap items-center gap-2">
            <span className="size-3 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden="true" />
            <span className="w-36 text-muted-foreground">{s.label}</span>
            <span className="tabular font-medium">{bnNum(s.value)}</span>
            <span className="tabular text-xs text-muted-foreground">({Math.round((s.value / total) * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
