import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import { bnNum, countOf } from "@/lib/bn";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, MessageSquareText } from "lucide-react";
import { DailyChart, type DailyPoint } from "@/components/admin/daily-chart";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { StatusDonut } from "@/components/admin/status-donut";
import { CourierStats } from "@/components/admin/courier-stats";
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

/** One colour per order stage, from waiting (amber) to on the road (green), used by the queue and its bars. */
const queueColor: Record<string, string> = {
  pending: "#D97706",
  confirmed: "#0284C7",
  processing: "#2563EB",
  packed: "#7C3AED",
  shipped: "#0D9488",
  out_for_delivery: "#16A34A",
};

const RANGES = [7, 14, 30, 90] as const;

type Totals = {
  money: boolean;
  products: number;
  customers: number;
  orders: number;
  today_orders: number;
  today_sales: number | null;
  total_sales: number | null;
  pending: number;
  processing: number;
  completed: number;
  cancelled: number;
  other: number;
};

export default function DashboardPage({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh]" />}>
      <Dashboard searchParams={searchParams} />
    </Suspense>
  );
}

async function Dashboard({ searchParams }: Pick<PageProps<"/admin">, "searchParams">) {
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
  const rawDays = Number((await searchParams).days);
  const days = (RANGES as readonly number[]).includes(rawDays) ? rawDays : 14;
  const [{ data, error }, totalsRes] = await Promise.all([
    db.rpc("admin_dashboard", { p_days: days }),
    db.rpc("admin_dashboard_totals"),
  ]);
  if (error || !data)
    return (
      <p role="alert" className="text-destructive">
        The dashboard couldn&apos;t load. Refresh to try again.
      </p>
    );
  const d = data as Dashboard;
  const totals = (totalsRes.error ? null : totalsRes.data) as Totals | null;
  const aov =
    d.money && d.period.orders
      ? Math.round((d.period.revenue ?? 0) / Math.max(d.period.orders - d.period.cancelled, 1) / 100) * 100
      : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <nav aria-label="Date range" className="flex gap-1 rounded-lg border bg-card p-1 text-sm">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/admin?days=${r}`}
              aria-current={r === days ? "true" : undefined}
              className={
                r === days
                  ? "rounded-md bg-primary px-3 py-1 text-primary-foreground"
                  : "rounded-md px-3 py-1 hover:bg-secondary"
              }
            >
              {r} days
            </Link>
          ))}
        </nav>
      </div>

      {totals ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          <StatCard
            label="Total products"
            value={bnNum(totals.products)}
            accent="border-sky-200 bg-sky-50 text-sky-950"
            href="/admin/products"
          />
          <StatCard
            label="Total orders"
            value={bnNum(totals.orders)}
            accent="border-violet-200 bg-violet-50 text-violet-950"
            href="/admin/orders"
          />
          <StatCard
            label="Today's orders"
            value={bnNum(totals.today_orders)}
            accent="border-indigo-200 bg-indigo-50 text-indigo-950"
            href="/admin/orders"
          />
          <StatCard
            label="Total customers"
            value={bnNum(totals.customers)}
            accent="border-cyan-200 bg-cyan-50 text-cyan-950"
            href="/admin/customers"
          />
          {totals.money ? (
            <StatCard
              label="Today's sales"
              value={formatBDT(totals.today_sales ?? 0)}
              accent="border-emerald-200 bg-emerald-50 text-emerald-950"
            />
          ) : null}
          {totals.money ? (
            <StatCard
              label="Total sales"
              value={formatBDT(totals.total_sales ?? 0)}
              accent="border-green-200 bg-green-50 text-green-950"
              detail="excludes cancelled"
            />
          ) : null}
          <StatCard
            label="Pending orders"
            value={bnNum(totals.pending)}
            accent="border-amber-200 bg-amber-50 text-amber-950"
            href="/admin/orders?status=pending"
          />
          <StatCard
            label="Processing orders"
            value={bnNum(totals.processing)}
            accent="border-blue-200 bg-blue-50 text-blue-950"
            href="/admin/orders?status=processing"
          />
          <StatCard
            label="Delivered orders"
            value={bnNum(totals.completed)}
            accent="border-teal-200 bg-teal-50 text-teal-950"
            href="/admin/orders?status=delivered"
          />
          <StatCard
            label="Cancelled orders"
            value={bnNum(totals.cancelled)}
            accent="border-rose-200 bg-rose-50 text-rose-950"
            href="/admin/orders?status=cancelled"
          />
        </div>
      ) : (
        <p role="alert" className="rounded-md bg-warning/10 p-3 text-sm text-warning">
          Shop-wide totals aren&apos;t available yet. The period figures below still work.
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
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

      {totals ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-2 text-sm font-medium">Order trend, last {d.days} days</h2>
            <DailyChart series={d.series} measure="orders" />
          </section>
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Orders by status (all time)</h2>
            <StatusDonut
              slices={[
                { label: "Pending", value: totals.pending, color: "#D97706" },
                { label: "Processing", value: totals.processing, color: "#2563EB" },
                { label: "Delivered", value: totals.completed, color: "#0D9488" },
                { label: "Cancelled", value: totals.cancelled, color: "#E11D48" },
                { label: "Returned/refunded", value: totals.other, color: "#7C3AED" },
              ]}
            />
          </section>
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
        {d.money ? (
          <section className="rounded-lg border bg-card p-4">
            <h2 className="text-sm font-medium">Daily revenue</h2>
            <DailyChart series={d.series} measure="revenue" />
          </section>
        ) : (
          <div />
        )}
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">Orders to handle</h2>
          <ul className="divide-y text-sm">
            {queueOrder.map((s) => (
              <li key={s}>
                <Link
                  href={`/admin/orders?status=${s}`}
                  className="flex items-center justify-between py-2 hover:text-primary"
                >
                  <span className="flex items-center gap-2">
                    <span className="size-2.5 rounded-full" style={{ background: queueColor[s] }} aria-hidden="true" />
                    {orderStatusLabel[s]}
                  </span>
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
      <Suspense fallback={<Skeleton className="h-40 w-full rounded-xl" />}>
        <CourierStats />
      </Suspense>
    </div>
  );
}
