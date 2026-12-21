import { createSupabaseServerClient } from "@/lib/supabase/server";

const names: Record<string, string> = { steadfast: "Steadfast", pathao: "Pathao" };
/** Each courier keeps its own colour so the two blocks are never confused. */
const look: Record<string, { box: string; chip: string; bar: string }> = {
  steadfast: { box: "border-teal-200 bg-teal-50/40", chip: "bg-teal-600", bar: "bg-teal-600" },
  pathao: { box: "border-rose-200 bg-rose-50/40", chip: "bg-rose-600", bar: "bg-rose-600" },
};
const fallback = { box: "bg-card", chip: "bg-slate-500", bar: "bg-slate-500" };

function bucket(status: string): "delivered" | "returned" | "pending" {
  const s = status.toLowerCase();
  if (s.includes("deliver") && !s.includes("undeliver") && !s.includes("fail")) return "delivered";
  if (s.includes("return") || s.includes("cancel")) return "returned";
  return "pending";
}

/** Parcel counts per courier from the shipments table. These are parcels, not customer orders. */
export async function CourierStats() {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("shipments").select("courier, status").limit(5000);
  if (error) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Courier numbers couldn&apos;t load. Refresh to try again.
      </p>
    );
  }
  const rows = new Map<string, { total: number; delivered: number; returned: number; pending: number }>();
  for (const s of data ?? []) {
    const r = rows.get(s.courier as string) ?? { total: 0, delivered: 0, returned: 0, pending: 0 };
    r.total += 1;
    r[bucket(String(s.status))] += 1;
    rows.set(s.courier as string, r);
  }
  return (
    <section aria-label="Courier shipments" className="rounded-xl border bg-card p-4 shadow-xs">
      <h2 className="font-semibold">Courier shipments</h2>
      <p className="mb-3 text-xs text-muted-foreground">
        Parcels booked with each courier (not customer orders). Success rate = delivered ÷ (delivered + returned).
      </p>
      {rows.size === 0 ? (
        <p className="text-sm text-muted-foreground">No parcels have been booked yet.</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {[...rows.entries()].map(([courier, r]) => {
            const done = r.delivered + r.returned;
            return (
              <div
                key={courier}
                className={`rounded-xl border p-4 text-sm shadow-xs ${(look[courier] ?? fallback).box}`}
              >
                <p className="flex items-center gap-2 font-semibold">
                  <span className={`size-2.5 rounded-full ${(look[courier] ?? fallback).chip}`} aria-hidden="true" />
                  {names[courier] ?? courier}
                </p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
                  <dt className="text-muted-foreground">Total shipments</dt>
                  <dd className="text-right font-semibold">{r.total}</dd>
                  <dt className="text-muted-foreground">Delivered</dt>
                  <dd className="text-right font-semibold text-emerald-700">{r.delivered}</dd>
                  <dt className="text-muted-foreground">Returned or cancelled</dt>
                  <dd className="text-right font-semibold text-rose-700">{r.returned}</dd>
                  <dt className="text-muted-foreground">Pending delivery</dt>
                  <dd className="text-right font-semibold text-amber-700">{r.pending}</dd>
                  <dt className="text-muted-foreground">Success rate</dt>
                  <dd className="text-right font-semibold">
                    {done ? `${Math.round((r.delivered / done) * 100)}%` : "–"}
                  </dd>
                </dl>
                <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                  <span
                    className={`block h-full rounded-full ${(look[courier] ?? fallback).bar}`}
                    style={{ width: `${done ? Math.round((r.delivered / done) * 100) : 0}%` }}
                  />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
