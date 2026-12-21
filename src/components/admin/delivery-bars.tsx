/** Delivered / cancelled / returned bars for one courier. Colours are fixed per outcome, never mixed between couriers. */
export type DeliveryBar = {
  key: "delivered" | "cancelled" | "returned";
  label: string;
  percent: number | null;
  count?: number | null;
};

const COLOR = { delivered: "bg-success", cancelled: "bg-warning", returned: "bg-destructive" } as const;

export function DeliveryBars({ title, bars }: { title: string; bars: DeliveryBar[] }) {
  return (
    <figure className="space-y-1.5" aria-label={title}>
      {bars.map((b) => (
        <div
          key={b.key}
          className="grid grid-cols-[4.5rem_1fr_auto] items-center gap-2 text-xs sm:grid-cols-[5.5rem_1fr_auto]"
        >
          <span className="text-muted-foreground">{b.label}</span>
          <span
            className="h-3 overflow-hidden rounded-full bg-secondary"
            role="img"
            aria-label={`${b.label} ${b.percent ?? "unknown"}%`}
          >
            <span
              className={`block h-full rounded-full ${COLOR[b.key]}`}
              style={{ width: `${Math.max(0, Math.min(100, b.percent ?? 0))}%` }}
            />
          </span>
          <span className="tabular w-20 text-right font-medium">
            {b.percent == null ? "–" : `${b.percent}%`}
            {b.count != null ? <span className="font-normal text-muted-foreground"> ({b.count})</span> : null}
          </span>
        </div>
      ))}
    </figure>
  );
}
