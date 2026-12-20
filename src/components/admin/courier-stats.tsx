import { createSupabaseServerClient } from "@/lib/supabase/server";

const names: Record<string, string> = { steadfast: "Steadfast", pathao: "Pathao" };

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
    <section aria-label="Courier shipments" className="rounded-xl border bg-card p-4">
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
              <div key={courier} className="rounded-lg border p-3 text-sm">
                <p className="font-medium">{names[courier] ?? courier}</p>
                <dl className="mt-2 grid grid-cols-2 gap-y-1">
                  <dt className="text-muted-foreground">Shipments</dt>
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
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
