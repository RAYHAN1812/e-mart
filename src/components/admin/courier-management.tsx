import { displayOrderNumber } from "@/lib/order-number";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { Pagination } from "@/components/store/pagination";
import { Badge } from "@/components/ui/badge";
import {
  COURIER_PER_PAGE,
  courierFilters,
  courierTabLabel,
  courierTabs,
  courierTabTone,
  listCourierManagement,
  parseCourierFilters,
  shipmentStatusTone,
} from "@/lib/admin/couriers";
import { shipmentStatusLabel } from "@/lib/admin/orders";
import { SyncPendingButton } from "@/app/admin/(console)/couriers/sync-button";
import { CourierBooking, RefreshShipment } from "@/app/admin/(console)/orders/[number]/order-actions";
import { bnDateTime, bnNum } from "@/lib/bn";
import { pathaoConfigured } from "@/lib/couriers/pathao";
import { steadfastConfigured } from "@/lib/couriers/steadfast";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

type Props = {
  searchParams: Record<string, string | string[] | undefined>;
  basePath: string;
  extraParams?: Record<string, string>;
  canWrite: boolean;
};

export async function CourierManagement({ searchParams, basePath, extraParams = {}, canWrite }: Props) {
  const filters = parseCourierFilters(searchParams);
  const [{ rows, total, counts, error }] = await Promise.all([listCourierManagement(filters)]);

  const buildHref = (overrides: Record<string, string | undefined>) => {
    const merged: Record<string, string | undefined> = {
      ...extraParams,
      ctab: filters.ctab === "all" ? undefined : filters.ctab,
      courier: filters.courier === "all" ? undefined : filters.courier,
      q: filters.q,
      page: undefined,
      ...overrides,
    };
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries(merged)) {
      if (v) q.set(k, v);
    }
    return `${basePath}${q.size ? `?${q}` : ""}`;
  };

  const steadfastReady = steadfastConfigured();
  const pathaoReady = pathaoConfigured();
  const availableCouriers: { id: "steadfast" | "pathao"; name: string; ready: boolean }[] = [
    { id: "steadfast", name: "Steadfast", ready: steadfastReady },
    { id: "pathao", name: "Pathao", ready: pathaoReady },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
        <div className="space-y-0.5 text-sm">
          <p className="font-medium">Courier Management</p>
          <p className="text-xs text-muted-foreground">
            Live orders and Steadfast/Pathao shipments. Status sync only reads courier updates and never creates
            bookings.
          </p>
        </div>
        {canWrite ? <SyncPendingButton /> : null}
      </div>

      <nav aria-label="Courier shipment filter" className="flex flex-wrap gap-2">
        {courierTabs.map((tab) => {
          const active = filters.ctab === tab;
          return (
            <Link
              key={tab}
              href={buildHref({ ctab: tab === "all" ? undefined : tab, page: undefined })}
              aria-current={active ? "page" : undefined}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors sm:text-sm",
                active ? "bg-primary text-primary-foreground shadow-sm" : courierTabTone[tab],
              )}
            >
              <span>{courierTabLabel[tab]}</span>
              <span className="tabular">({bnNum(counts[tab])})</span>
            </Link>
          );
        })}
      </nav>

      <form
        action={basePath}
        method="get"
        role="search"
        className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3 text-sm"
      >
        {Object.entries(extraParams).map(([k, v]) => (
          <input key={k} type="hidden" name={k} value={v} />
        ))}
        {filters.ctab !== "all" ? <input type="hidden" name="ctab" value={filters.ctab} /> : null}
        <label className="grid min-w-[220px] flex-1 gap-1 sm:max-w-xs">
          <span className="text-xs text-muted-foreground">Search</span>
          <input
            name="q"
            defaultValue={filters.q ?? ""}
            placeholder="Order #, name, phone, CID or tracking"
            className="h-9 rounded-md border border-input bg-background px-3 text-sm"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Courier</span>
          <select
            name="courier"
            defaultValue={filters.courier}
            className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
          >
            {courierFilters.map((c) => (
              <option key={c} value={c}>
                {c === "all" ? "All couriers" : c === "steadfast" ? "Steadfast" : "Pathao"}
              </option>
            ))}
          </select>
        </label>
        <button
          type="submit"
          className="h-9 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:opacity-90"
        >
          Apply
        </button>
        {filters.q || filters.courier !== "all" ? (
          <Link
            href={buildHref({ q: undefined, courier: undefined, page: undefined })}
            className="h-9 px-2 text-sm leading-9 text-muted-foreground hover:text-foreground"
          >
            Clear
          </Link>
        ) : null}
      </form>

      {error ? (
        <p
          role="alert"
          className="rounded-md border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive"
        >
          {error}
        </p>
      ) : null}

      <div
        role="region"
        aria-label="Courier parcels"
        tabIndex={0}
        className="overflow-x-auto rounded-lg border bg-card"
      >
        <table className="w-full min-w-[980px] text-left text-sm">
          <thead className="border-b bg-muted/40 text-xs font-medium tracking-wide text-muted-foreground uppercase">
            <tr>
              <th className="p-3">Order ID</th>
              <th className="p-3">Customer</th>
              <th className="p-3">Phone</th>
              <th className="p-3">Amount / COD</th>
              <th className="p-3">Order Status</th>
              <th className="p-3">Courier</th>
              <th className="p-3">Tracking &amp; Status</th>
              <th className="p-3">Booked / Updated</th>
              <th className="p-3">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((row) => {
              const s = row.shipment;
              const label = s ? (shipmentStatusLabel[s.status] ?? s.status.replace(/_/g, " ")) : null;
              return (
                <tr key={row.id} className="align-top transition-colors hover:bg-muted/20">
                  <td className="p-3 whitespace-nowrap">
                    <Link href={`/admin/orders/${row.number}`} className="font-semibold text-primary hover:underline">
                      {displayOrderNumber(row.number)}
                    </Link>
                    <p className="mt-0.5 text-xs text-muted-foreground">{bnDateTime(row.placed_at)}</p>
                  </td>
                  <td className="max-w-[230px] p-3">
                    <p className="font-medium">{row.customer_name}</p>
                    <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground" title={row.address}>
                      {row.address}
                    </p>
                  </td>
                  <td className="tabular p-3 whitespace-nowrap">{row.phone}</td>
                  <td className="tabular p-3 whitespace-nowrap">
                    <p className="font-semibold">{formatBDT(row.grand_total)}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {row.cod_to_collect > 0 ? `COD: ${formatBDT(s ? s.cod_amount : row.cod_to_collect)}` : "Prepaid"}
                    </p>
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    <OrderStatusBadge status={row.status} />
                  </td>
                  <td className="p-3 whitespace-nowrap">
                    {s ? (
                      <Badge tone="info" className="tracking-wide uppercase">
                        {s.courier}
                      </Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">Not sent</span>
                    )}
                  </td>
                  <td className="max-w-[230px] p-3">
                    {s ? (
                      <div className="space-y-1">
                        {s.consignment_id ? (
                          <p className="font-mono text-xs text-muted-foreground">CID: {s.consignment_id}</p>
                        ) : null}
                        {s.tracking_code ? (
                          <p className="rounded bg-muted px-2 py-0.5 font-mono text-xs font-medium break-all">
                            {s.tracking_code}
                          </p>
                        ) : null}
                        <Badge tone={shipmentStatusTone(s.status)}>{label}</Badge>
                        {s.status === "failed" && s.booking_error ? (
                          <p className="text-xs text-destructive">{s.booking_error}</p>
                        ) : null}
                      </div>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </td>
                  <td className="p-3 text-xs whitespace-nowrap text-muted-foreground">
                    {s ? (
                      <div className="space-y-0.5">
                        <p>
                          <span className="font-medium text-foreground">Booked:</span> {bnDateTime(s.booked_at)}
                        </p>
                        <p>
                          <span className="font-medium text-foreground">Updated:</span>{" "}
                          {s.last_synced_at ? bnDateTime(s.last_synced_at) : bnDateTime(s.updated_at)}
                        </p>
                      </div>
                    ) : (
                      <span>—</span>
                    )}
                  </td>
                  <td className="p-3">
                    <div className="flex min-w-[170px] flex-col gap-1.5">
                      {s?.tracking_url ? (
                        <a
                          href={s.tracking_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground hover:opacity-90"
                        >
                          <ExternalLink className="size-3.5" aria-hidden="true" />
                          Track Order
                        </a>
                      ) : null}
                      {canWrite && s?.consignment_id && (s.courier === "steadfast" || s.courier === "pathao") ? (
                        <RefreshShipment shipmentId={s.id} number={row.number} />
                      ) : null}
                      {canWrite && row.can_book ? (
                        <CourierBooking orderId={row.id} number={row.number} couriers={availableCouriers} />
                      ) : null}
                      <details className="text-xs">
                        <summary className="cursor-pointer font-medium text-primary hover:underline">
                          Details{s?.events.length ? ` (${s.events.length})` : ""}
                        </summary>
                        <div className="mt-2 space-y-2 rounded-md border bg-muted/30 p-2.5 text-left">
                          <div>
                            <p className="font-medium text-foreground">Delivery address</p>
                            <p className="text-muted-foreground">{row.address}</p>
                          </div>
                          {s?.consignment_id ? (
                            <p>
                              <span className="font-medium text-foreground">Consignment ID:</span>{" "}
                              <span className="font-mono">{s.consignment_id}</span>
                            </p>
                          ) : null}
                          {s?.booking_error ? (
                            <p className="text-destructive">
                              <span className="font-medium">Last error:</span> {s.booking_error}
                            </p>
                          ) : null}
                          {s?.events.length ? (
                            <div className="space-y-1">
                              <p className="font-medium text-foreground">Status history</p>
                              <ul className="space-y-1 border-l pl-2">
                                {s.events.map((ev) => (
                                  <li key={ev.id} className="space-y-0.5">
                                    <div className="flex flex-wrap items-center gap-1.5">
                                      <Badge tone={shipmentStatusTone(ev.status)}>
                                        {shipmentStatusLabel[ev.status] ?? ev.status.replace(/_/g, " ")}
                                      </Badge>
                                      <span className="text-[11px] text-muted-foreground">
                                        {bnDateTime(ev.occurred_at)}
                                      </span>
                                    </div>
                                    {ev.description ? (
                                      <p className="text-[11px] text-muted-foreground">{ev.description}</p>
                                    ) : null}
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : (
                            <p className="text-muted-foreground">No shipment history yet.</p>
                          )}
                          <Link href={`/admin/orders/${row.number}`} className="inline-block text-primary underline">
                            Open order {displayOrderNumber(row.number)}
                          </Link>
                        </div>
                      </details>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length ? (
              <tr>
                <td colSpan={9} className="p-8 text-center text-muted-foreground">
                  No orders match this filter.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      <Pagination
        page={filters.page}
        total={total}
        perPage={COURIER_PER_PAGE}
        basePath={basePath}
        params={{
          ...extraParams,
          ctab: filters.ctab === "all" ? undefined : filters.ctab,
          courier: filters.courier === "all" ? undefined : filters.courier,
          q: filters.q,
        }}
      />
    </div>
  );
}
