import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnDateTime } from "@/lib/bn";
import { shipmentStatusLabel } from "@/lib/admin/orders";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { SteadfastCheck } from "../orders/[number]/order-actions";
import { SyncPendingButton } from "./sync-button";

export const metadata: Metadata = { title: "Couriers" };

export default function CouriersPage() {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">Couriers</h1>
        <p className="text-sm text-muted-foreground">
          Live counts from your orders and shipments. Checking statuses never books or changes a courier order.
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

const NOT_LIVE = ["failed", "booking", "cancelled"];
const BOOKABLE = ["confirmed", "processing", "packed"];

type Recent = {
  id: string;
  courier: string;
  consignment_id: string | null;
  tracking_code: string | null;
  tracking_url: string | null;
  status: string;
  booked_at: string;
  last_synced_at: string | null;
  booking_error: string | null;
  orders: { number: string } | null;
};

async function Content() {
  const ctx = await requirePermission("orders.read");
  const db = await createSupabaseServerClient();
  const count = async (status?: string) => {
    let q = db.from("orders").select("id", { count: "exact", head: true });
    if (status) q = q.eq("status", status);
    return (await q).count ?? 0;
  };
  const [total, pending, confirmed, delivered, cancelled, withCourier, bookable, recent] = await Promise.all([
    count(),
    count("pending"),
    count("confirmed"),
    count("delivered"),
    count("cancelled"),
    db
      .from("shipments")
      .select("id", { count: "exact", head: true })
      .not("status", "in", `(${NOT_LIVE.join(",")})`)
      .then((r) => r.count ?? 0),
    db.from("orders").select("id, shipments(status)").in("status", BOOKABLE).limit(2000),
    db
      .from("shipments")
      .select(
        "id, courier, consignment_id, tracking_code, tracking_url, status, booked_at, last_synced_at, booking_error, orders(number)",
      )
      .order("booked_at", { ascending: false })
      .limit(30),
  ]);
  const notSent = ((bookable.data ?? []) as { shipments: { status: string }[] }[]).filter(
    (o) => !o.shipments.some((s) => !NOT_LIVE.includes(s.status)),
  ).length;
  const rows = (recent.data ?? []) as unknown as Recent[];
  const canWrite = can(ctx, "orders.write");

  const stats: [string, number][] = [
    ["Total orders", total],
    ["With courier", withCourier],
    ["Not sent (ready to book)", notSent],
    ["Pending", pending],
    ["Confirmed", confirmed],
    ["Delivered", delivered],
    ["Cancelled", cancelled],
  ];
  return (
    <>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {stats.map(([label, n]) => (
          <div key={label} className="rounded-lg border bg-card p-4">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="mt-1 text-2xl font-semibold tabular-nums">{n.toLocaleString("en-US")}</dd>
          </div>
        ))}
      </dl>
      {canWrite ? (
        <div className="flex flex-wrap items-start gap-6 rounded-lg border bg-card p-4">
          <SyncPendingButton />
          <SteadfastCheck />
        </div>
      ) : null}
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            <tr>
              <th className="p-3">Order</th>
              <th className="p-3">Courier</th>
              <th className="p-3">Consignment / tracking</th>
              <th className="p-3">Status</th>
              <th className="p-3">Booked</th>
              <th className="p-3">Last synced</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-b align-top last:border-0">
                <td className="p-3">
                  {s.orders ? (
                    <Link href={`/admin/orders/${s.orders.number}`} className="text-primary underline">
                      {s.orders.number}
                    </Link>
                  ) : (
                    "-"
                  )}
                </td>
                <td className="p-3 capitalize">{s.courier}</td>
                <td className="p-3">
                  {s.consignment_id ?? "-"}
                  {s.tracking_code ? (
                    <>
                      <br />
                      {s.tracking_url ? (
                        <a href={s.tracking_url} target="_blank" rel="noreferrer" className="text-primary underline">
                          {s.tracking_code}
                        </a>
                      ) : (
                        s.tracking_code
                      )}
                    </>
                  ) : null}
                </td>
                <td className="p-3">
                  {shipmentStatusLabel[s.status] ?? s.status}
                  {s.booking_error ? <p className="mt-1 max-w-xs text-xs text-destructive">{s.booking_error}</p> : null}
                </td>
                <td className="p-3 whitespace-nowrap">{bnDateTime(s.booked_at)}</td>
                <td className="p-3 whitespace-nowrap">
                  {s.last_synced_at ? bnDateTime(s.last_synced_at) : "Not synced"}
                </td>
              </tr>
            ))}
            {!rows.length ? (
              <tr>
                <td colSpan={6} className="p-6 text-center text-muted-foreground">
                  No shipments yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
