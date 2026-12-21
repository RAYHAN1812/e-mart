import Link from "next/link";
import { Truck } from "lucide-react";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { formatBDT } from "@/lib/money";
import {
  GROUP_LABEL,
  GROUP_ORDER,
  summariseCouriers,
  type CourierSummary,
  type ShipmentRow,
  type StatusGroup,
} from "@/lib/couriers/stats";

const names: Record<string, string> = { steadfast: "Steadfast", pathao: "Pathao", redx: "RedX", manual: "Manual" };
const nameOf = (c: string) => names[c] ?? c.charAt(0).toUpperCase() + c.slice(1);

/** Each courier keeps its own colour; couriers we haven't styled get the next free one, in a stable order. */
const LOOKS = [
  { box: "border-teal-200 bg-teal-50/40", chip: "bg-teal-600", text: "text-teal-700" },
  { box: "border-rose-200 bg-rose-50/40", chip: "bg-rose-600", text: "text-rose-700" },
  { box: "border-indigo-200 bg-indigo-50/40", chip: "bg-indigo-600", text: "text-indigo-700" },
  { box: "border-amber-200 bg-amber-50/40", chip: "bg-amber-600", text: "text-amber-700" },
];
const FIXED: Record<string, number> = { steadfast: 0, pathao: 1 };
const lookOf = (courier: string, order: string[]) => {
  const i = FIXED[courier] ?? Math.max(2, 2 + order.filter((c) => !(c in FIXED)).indexOf(courier));
  return LOOKS[i % LOOKS.length]!;
};

const GROUP_COLOR: Record<StatusGroup, string> = {
  delivered: "bg-emerald-500",
  returned: "bg-rose-500",
  cancelled: "bg-orange-500",
  failed: "bg-red-700",
  pending: "bg-amber-400",
  in_transit: "bg-sky-500",
  out_for_delivery: "bg-indigo-500",
  hold: "bg-slate-400",
  other: "bg-slate-300",
};

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" })
    : "–";
const pctText = (n: number | null) => (n == null ? "–" : `${n}%`);

/** All saved shipment rows booked since `since`, read 1000 at a time (the API returns at most 1000 per request). */
async function loadShipments(days: number | null): Promise<ShipmentRow[] | null> {
  const db = await createSupabaseServerClient();
  const since = days ? new Date(Date.now() - days * 86_400_000).toISOString() : null;
  const rows: ShipmentRow[] = [];
  for (let page = 0; page < 30; page++) {
    let q = db
      .from("shipments")
      .select("courier, status, cod_amount, booked_at, updated_at, last_synced_at")
      .order("booked_at", { ascending: false })
      .range(page * 1000, page * 1000 + 999);
    if (since) q = q.gte("booked_at", since);
    const { data, error } = await q;
    if (error) return null;
    rows.push(...(data as ShipmentRow[]));
    if ((data?.length ?? 0) < 1000) break;
  }
  return rows;
}

function Compare({
  title,
  note,
  couriers,
  order,
  value,
  format,
  max,
}: {
  title: string;
  note?: string;
  couriers: CourierSummary[];
  order: string[];
  value: (c: CourierSummary) => number | null;
  format: (n: number | null) => string;
  max: number;
}) {
  return (
    <figure className="rounded-lg border bg-card p-3" aria-label={title}>
      <figcaption className="text-sm font-medium">{title}</figcaption>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      <div className="mt-2 space-y-2">
        {couriers.map((c) => {
          const v = value(c);
          return (
            <div key={c.courier} className="grid grid-cols-[4.5rem_1fr_3.5rem] items-center gap-2 text-xs">
              <span className="truncate text-muted-foreground">{nameOf(c.courier)}</span>
              <span
                className="h-2.5 overflow-hidden rounded-full bg-secondary"
                role="img"
                aria-label={`${nameOf(c.courier)} ${format(v)}`}
              >
                <span
                  className={`block h-full rounded-full ${lookOf(c.courier, order).chip}`}
                  style={{ width: `${v == null ? 0 : Math.max(2, Math.min(100, (v / max) * 100))}%` }}
                />
              </span>
              <span className="tabular text-right font-medium">{format(v)}</span>
            </div>
          );
        })}
      </div>
    </figure>
  );
}

function Stacked({ couriers, groups, label }: { couriers: CourierSummary[]; groups: StatusGroup[]; label: string }) {
  return (
    <figure className="rounded-lg border bg-card p-3" aria-label={label}>
      <figcaption className="text-sm font-medium">{label}</figcaption>
      <div className="mt-2 space-y-2.5">
        {couriers.map((c) => {
          const total = groups.reduce((n, g) => n + c.counts[g], 0);
          return (
            <div key={c.courier} className="grid grid-cols-[4.5rem_1fr] items-center gap-2 text-xs">
              <span className="truncate text-muted-foreground">{nameOf(c.courier)}</span>
              <span
                className="flex h-3 overflow-hidden rounded-full bg-secondary"
                role="img"
                aria-label={`${nameOf(c.courier)}: ${groups.map((g) => `${GROUP_LABEL[g]} ${c.counts[g]}`).join(", ")}`}
              >
                {groups.map((g) =>
                  c.counts[g] ? (
                    <span
                      key={g}
                      className={GROUP_COLOR[g]}
                      style={{ width: `${(c.counts[g] / total) * 100}%` }}
                      title={`${GROUP_LABEL[g]}: ${c.counts[g]}`}
                    />
                  ) : null,
                )}
              </span>
            </div>
          );
        })}
      </div>
      <ul className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {groups.map((g) => (
          <li key={g} className="flex items-center gap-1.5">
            <span className={`size-2.5 rounded-sm ${GROUP_COLOR[g]}`} aria-hidden="true" />
            {GROUP_LABEL[g]}
          </li>
        ))}
      </ul>
    </figure>
  );
}

/**
 * Parcel counts per courier from the saved shipments table, filtered by booking date. These are parcels, not
 * customer orders, and this page never calls a courier API: statuses are as last saved by webhooks or "Check status".
 */
export async function CourierStats({ days, baseDays }: { days: number | null; baseDays: number }) {
  const rows = await loadShipments(days);
  if (!rows) {
    return (
      <p role="alert" className="text-sm text-destructive">
        Courier numbers couldn&apos;t load. Refresh to try again.
      </p>
    );
  }
  return <CourierStatsView rows={rows} days={days} baseDays={baseDays} />;
}

export function CourierStatsView({
  rows,
  days,
  baseDays,
}: {
  rows: ShipmentRow[];
  days: number | null;
  baseDays: number;
}) {
  const { couriers, bookingFailed } = summariseCouriers(rows);
  const order = couriers.map((c) => c.courier);
  const presentGroups = GROUP_ORDER.filter((g) => couriers.some((c) => c.counts[g] > 0));
  const range = days ? `Booked in the last ${days} days` : "All time";
  const tab = (active: boolean) =>
    active ? "rounded-md bg-primary px-2.5 py-1 text-primary-foreground" : "rounded-md px-2.5 py-1 hover:bg-secondary";

  return (
    <section aria-label="Courier shipments" className="space-y-4 rounded-xl border bg-card p-4 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-semibold">Courier shipments</h2>
          <p className="text-xs text-muted-foreground">
            {range}. Parcels booked with each courier (not customer orders), from our saved shipment records. No courier
            is called when this page loads; statuses are as last updated by courier webhooks or Check status.
          </p>
        </div>
        <nav aria-label="Courier date range" className="flex gap-1 rounded-lg border p-1 text-xs">
          <Link href={`/admin?days=${baseDays}`} className={tab(days != null)}>
            Last {baseDays} days
          </Link>
          <Link href={`/admin?days=${baseDays}&couriers=all`} className={tab(days == null)}>
            All time
          </Link>
        </nav>
      </div>

      {couriers.length === 0 ? (
        <p className="rounded-lg bg-secondary p-3 text-sm text-muted-foreground">
          No parcels were booked {days ? `in the last ${days} days` : "yet"}. Booked shipments appear here
          automatically.
        </p>
      ) : (
        <>
          <div className="grid gap-3 lg:grid-cols-2">
            <Compare
              title="Delivery success rate"
              note="Delivered ÷ finished parcels (delivered, returned, cancelled, failed)."
              couriers={couriers}
              order={order}
              value={(c) => c.successRate}
              format={pctText}
              max={100}
            />
            <Compare
              title="Return or cancel rate"
              note="Returned + cancelled ÷ finished parcels. Steadfast reports returns as “cancelled”, Pathao has a separate “returned”, so they are combined for a fair comparison."
              couriers={couriers}
              order={order}
              value={(c) => c.returnRate}
              format={pctText}
              max={100}
            />
            <Compare
              title="Shipment volume"
              couriers={couriers}
              order={order}
              value={(c) => c.total}
              format={(n) => String(n ?? 0)}
              max={Math.max(1, ...couriers.map((c) => c.total))}
            />
            <Stacked
              couriers={couriers}
              groups={["delivered", "returned", "cancelled", "failed"]}
              label="Delivered vs returned, cancelled or failed"
            />
          </div>
          <Stacked couriers={couriers} groups={presentGroups} label="Status distribution (all booked parcels)" />

          <div className="grid gap-3 sm:grid-cols-2">
            {couriers.map((c) => {
              const look = lookOf(c.courier, order);
              const shown = GROUP_ORDER.filter((g) => c.counts[g] > 0 && g !== "delivered");
              return (
                <article key={c.courier} className={`rounded-xl border p-4 text-sm shadow-xs ${look.box}`}>
                  <header className="flex items-center gap-2 font-semibold">
                    <span
                      className={`grid size-7 place-items-center rounded-md text-white ${look.chip}`}
                      aria-hidden="true"
                    >
                      <Truck className="size-4" />
                    </span>
                    {nameOf(c.courier)}
                  </header>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
                    <dt className="text-muted-foreground">Total shipments</dt>
                    <dd className="tabular text-right font-semibold">{c.total}</dd>
                    <dt className="text-muted-foreground">Delivered</dt>
                    <dd className="tabular text-right font-semibold text-emerald-700">{c.counts.delivered}</dd>
                    {shown.map((g) => (
                      <div key={g} className="contents">
                        <dt className="text-muted-foreground">{GROUP_LABEL[g]}</dt>
                        <dd className="tabular text-right font-semibold">{c.counts[g]}</dd>
                      </div>
                    ))}
                    <dt className="text-muted-foreground">Success rate</dt>
                    <dd className="tabular text-right font-semibold">{pctText(c.successRate)}</dd>
                    <dt className="text-muted-foreground">Return or cancel rate</dt>
                    <dd className="tabular text-right font-semibold">{pctText(c.returnRate)}</dd>
                    <dt className="text-muted-foreground">COD value booked</dt>
                    <dd className="tabular text-right font-semibold">{formatBDT(c.codValue)}</dd>
                  </dl>
                  {c.otherStatuses.length ? (
                    <p className="mt-2 text-xs text-muted-foreground">
                      “Other status” is not mapped to a delivery outcome: {c.otherStatuses.join(", ")}.
                    </p>
                  ) : null}
                  <p className="mt-3 text-xs text-muted-foreground">Last status update saved: {when(c.lastUpdated)}</p>
                </article>
              );
            })}
          </div>
          {bookingFailed ? (
            <p className="text-xs text-muted-foreground">
              {bookingFailed} booking attempt{bookingFailed === 1 ? "" : "s"} failed at the courier and{" "}
              {bookingFailed === 1 ? "is" : "are"} not counted as shipments.
            </p>
          ) : null}
        </>
      )}
    </section>
  );
}
