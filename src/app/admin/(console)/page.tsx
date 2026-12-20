import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import { bnNum, countOf } from "@/lib/bn";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, MessageSquareText } from "lucide-react";
import { DailyChart, type DailyPoint } from "@/components/admin/daily-chart";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { StatCard } from "@/components/admin/stat-card";
import { can } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { formatBDT } from "@/lib/money";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

type Dashboard = {
  days: number;
  money: boolean;
  today: { orders: number; revenue: number | null };
  period: { orders: number; revenue: number | null; delivered: number; cancelled: number };
  previous: { orders: number; revenue: number | null };
  series: DailyPoint[];
  queue: Partial<Record<OrderStatus, number>>;
  low_stock_count: number;
  low_stock: { name: string; slug: string; sku: string; title: string; available: number; threshold: number }[];
  top_products: { name: string; units: number; revenue: number | null }[];
  recent: {
    number: string;
    customer_name: string;
    status: OrderStatus;
    grand_total: number;
    payment_method: string;
    placed_at: string;
  }[];
  reviews_pending: number;
};

function change(cur: number, prev: number) {
  if (!prev) return undefined;
  const pct = Math.round(((cur - prev) / prev) * 100);
  return { direction: pct >= 0 ? ("up" as const) : ("down" as const), text: `${pct >= 0 ? "+" : ""}${pct}%` };
}

const queueOrder: OrderStatus[] = ["pending", "confirmed", "processing", "packed", "shipped", "out_for_delivery"];

export default function DashboardPage() {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh]" />}>
      <Dashboard />
    </Suspense>
  );
}

async function Dashboard() {
  const ctx = await requireStaff();
  if (!can(ctx, "orders.read") && !can(ctx, "reports.read")) {
    return (
      <div className="mx-auto max-w-3xl space-y-3">
        <h1 className="text-xl font-semibold">Welcome</h1>
        <p className="text-muted-foreground">Use the menu to get to the parts of the store you look after.</p>
      </div>
    );
  }
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("admin_dashboard", { p_days: 14 });
  if (error || !data)
    return <p className="text-destructive">The dashboard couldn&apos;t load. Refresh to try again.</p>;
  const d = data as Dashboard;
  const aov =
    d.money && d.period.orders
      ? Math.round((d.period.revenue ?? 0) / Math.max(d.period.orders - d.period.cancelled, 1) / 100) * 100
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Orders today"
          value={bnNum(d.today.orders)}
          detail={d.money ? formatBDT(d.today.revenue ?? 0) : undefined}
        />
        <StatCard
          label={`Orders, last ${d.days} days`}
          value={bnNum(d.period.orders)}
          trend={change(d.period.orders, d.previous.orders)}
          detail={d.previous.orders ? "vs previous period" : undefined}
        />
        {d.money ? (
          <>
            <StatCard
              label={`Revenue, last ${d.days} days`}
              value={formatBDT(d.period.revenue ?? 0)}
              trend={change(d.period.revenue ?? 0, d.previous.revenue ?? 0)}
              detail="excludes cancelled"
            />
            <StatCard label="Average order" value={aov ? formatBDT(aov) : "–"} />
          </>
        ) : (
          <>
            <StatCard label="Delivered" value={bnNum(d.period.delivered)} />
            <StatCard label="Cancelled or returned" value={bnNum(d.period.cancelled)} />
          </>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        <section className="rounded-lg border bg-card p-4">
          <h2 className="text-sm font-medium">Daily {d.money ? "revenue" : "orders"}</h2>
          <DailyChart series={d.series} measure={d.money ? "revenue" : "orders"} />
        </section>
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">Orders to handle</h2>
          <ul className="divide-y text-sm">
            {queueOrder.map((s) => (
              <li key={s}>
                <Link
                  href={`/admin/orders?status=${s}`}
                  className="flex items-center justify-between py-2 hover:text-primary"
                >
                  {orderStatusLabel[s]}
                  <span className="tabular font-medium">{bnNum(d.queue[s] ?? 0)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <div className="mt-4 space-y-2 text-sm">
            {d.low_stock_count > 0 ? (
              <Link
                href="/admin/inventory?filter=low"
                className="flex items-center gap-2 rounded-md bg-warning/10 px-3 py-2 text-warning"
              >
                <AlertTriangle className="size-4" aria-hidden="true" /> {countOf(d.low_stock_count, "product")} low on
                stock
              </Link>
            ) : null}
            {d.reviews_pending > 0 ? (
              <Link href="/admin/reviews" className="flex items-center gap-2 rounded-md bg-secondary px-3 py-2">
                <MessageSquareText className="size-4" aria-hidden="true" /> {countOf(d.reviews_pending, "review")}{" "}
                awaiting approval
              </Link>
            ) : null}
          </div>
        </section>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {can(ctx, "orders.read") ? (
          <section className="rounded-lg border bg-card">
            <div className="flex items-center justify-between p-4 pb-2">
              <h2 className="text-sm font-medium">Recent orders</h2>
              <Link href="/admin/orders" className="text-sm text-primary hover:underline">
                All orders
              </Link>
            </div>
            {d.recent.length ? (
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2 font-normal">Order</th>
                    <th className="px-4 py-2 font-normal">Customer</th>
                    <th className="px-4 py-2 font-normal">Status</th>
                    <th className="px-4 py-2 text-right font-normal">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y border-t">
                  {d.recent.map((o) => (
                    <tr key={o.number} className="hover:bg-secondary/60">
                      <td className="px-4 py-2">
                        <Link href={`/admin/orders/${o.number}`} className="font-medium hover:underline">
                          {displayOrderNumber(o.number)}
                        </Link>
                      </td>
                      <td className="px-4 py-2">{o.customer_name}</td>
                      <td className="px-4 py-2">
                        <OrderStatusBadge status={o.status} />
                      </td>
                      <td className="tabular px-4 py-2 text-right">{formatBDT(o.grand_total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">
                No orders yet. New orders appear here as soon as they&apos;re placed.
              </p>
            )}
          </section>
        ) : null}
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">Best sellers, last {bnNum(d.days)} days</h2>
          {d.top_products.length ? (
            <ol className="space-y-2 text-sm">
              {d.top_products.map((p) => (
                <li key={p.name} className="flex justify-between gap-3">
                  <span className="truncate">{p.name}</span>
                  <span className="tabular shrink-0 text-muted-foreground">{bnNum(p.units)} sold</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-muted-foreground">Sales will show here once orders come in.</p>
          )}
          {d.low_stock.length ? (
            <>
              <h2 className="mt-6 mb-3 text-sm font-medium">Low stock</h2>
              <ul className="space-y-2 text-sm">
                {d.low_stock.map((v) => (
                  <li key={v.sku} className="flex justify-between gap-3">
                    <span className="truncate">
                      {v.name}
                      {v.title !== "Default" ? `, ${v.title}` : ""}
                    </span>
                    <span className={`tabular shrink-0 ${v.available <= 0 ? "text-destructive" : "text-warning"}`}>
                      {bnNum(v.available)} left
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      </div>
    </div>
  );
}
