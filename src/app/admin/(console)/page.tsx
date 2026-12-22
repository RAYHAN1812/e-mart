import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import { bnNum, countOf } from "@/lib/bn";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import {
  AlertTriangle,
  Ban,
  Banknote,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  ClipboardCheck,
  Clock3,
  Cog,
  MessageSquareText,
  Package,
  PhoneCall,
  ShoppingBag,
  TrendingUp,
  Truck,
  Undo2,
  Users,
  Wallet,
} from "lucide-react";
import { DailyChart } from "@/components/admin/daily-chart";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { StatusDonut } from "@/components/admin/status-donut";
import { CourierStats } from "@/components/admin/courier-stats";
import { StatCard } from "@/components/admin/stat-card";
import { chartPoints, statusGroups } from "@/lib/admin/reports";
import { can } from "@/lib/auth/permissions";
import { requireStaff } from "@/lib/auth/session";
import { formatBDT } from "@/lib/money";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Dashboard" };

/** From admin_dashboard. `revenue` keeps its old name there but means sales; `delivered_value` is the revenue.
 *  Fields marked optional come with the database update 20261225000100. */
type Dashboard = {
  days: number;
  money: boolean;
  today: { orders: number; revenue: number | null };
  period: {
    orders: number;
    sale_orders?: number;
    revenue: number | null;
    delivered: number;
    delivered_value?: number | null;
    cancelled: number;
  };
  previous: { orders: number; revenue: number | null };
  series: { day: string; orders: number; revenue: number | null }[];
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
  total_delivered?: number | null;
  pending: number;
  confirmed?: number;
  on_the_way?: number;
  processing: number;
  completed: number;
  cancelled: number;
  other: number;
  incomplete?: number;
  held?: number | null;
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
  const sp = await searchParams;
  const rawDays = Number(sp.days);
  const allCouriers = sp.couriers === "all";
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
  const topMax = Math.max(1, ...d.top_products.map((p) => p.units));
  const queueMax = Math.max(1, ...queueOrder.map((q) => d.queue[q] ?? 0));
  // The same orders above and below the line: the ones that count as sales.
  const saleOrders = d.period.sale_orders ?? d.period.orders - d.period.cancelled;
  const aov = d.money && saleOrders > 0 ? Math.round((d.period.revenue ?? 0) / saleOrders / 100) * 100 : null;
  const chart = chartPoints(d.series.map((p) => ({ ...p, sales: p.revenue ?? 0, delivered: 0 })));
  const per = chart.unit.toLowerCase();

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">How the shop is doing, at a glance</p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {d.money ? (
            <Link href="/admin/reports" className="text-sm font-medium text-primary hover:underline">
              Full reports
            </Link>
          ) : null}
          <nav aria-label="Date range" className="flex gap-1 rounded-xl border bg-card p-1 text-sm shadow-xs">
            {RANGES.map((r) => (
              <Link
                key={r}
                href={`/admin?days=${r}`}
                aria-current={r === days ? "true" : undefined}
                className={
                  r === days
                    ? "rounded-lg bg-primary px-3 py-1.5 text-primary-foreground"
                    : "rounded-lg px-3 py-1.5 hover:bg-secondary"
                }
              >
                {r} days
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {totals ? (
        <>
          <section aria-label="Overview" className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">Overview</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
              <StatCard
                label="Total Products"
                value={bnNum(totals.products)}
                icon={Package}
                tone="sky"
                href="/admin/products"
              />
              <StatCard
                label="Total Orders"
                value={bnNum(totals.orders)}
                icon={ShoppingBag}
                tone="violet"
                href="/admin/orders"
              />
              <StatCard
                label="Today's Orders"
                value={bnNum(totals.today_orders)}
                icon={CalendarDays}
                tone="indigo"
                href="/admin/orders"
              />
              <StatCard
                label="Total Customers"
                value={bnNum(totals.customers)}
                icon={Users}
                tone="cyan"
                href="/admin/customers"
              />
              {totals.money ? (
                <StatCard
                  label="Today's Sales"
                  value={formatBDT(totals.today_sales ?? 0)}
                  icon={Wallet}
                  tone="emerald"
                />
              ) : null}
              {totals.money ? (
                <StatCard
                  label="Total Sales"
                  value={formatBDT(totals.total_sales ?? 0)}
                  icon={Banknote}
                  tone="green"
                  detail="without cancelled and returned"
                />
              ) : null}
            </div>
          </section>
          <section aria-label="Order status" className="space-y-2">
            <h2 className="text-sm font-semibold text-muted-foreground">Order status</h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard
                label="Pending"
                value={bnNum(totals.pending)}
                icon={Clock3}
                tone="amber"
                accent="border-amber-200 bg-amber-50/60"
                href="/admin/orders?status=pending"
              />
              {totals.confirmed === undefined || totals.on_the_way === undefined ? (
                <StatCard
                  label="Processing"
                  value={bnNum(totals.processing)}
                  icon={Cog}
                  tone="blue"
                  accent="border-blue-200 bg-blue-50/60"
                />
              ) : (
                <>
                  <StatCard
                    label="Confirmed"
                    value={bnNum(totals.confirmed)}
                    icon={ClipboardCheck}
                    tone="sky"
                    accent="border-sky-200 bg-sky-50/60"
                    href="/admin/orders?status=confirmed"
                  />
                  <StatCard
                    label="Packed or on the way"
                    value={bnNum(totals.on_the_way)}
                    icon={Truck}
                    tone="blue"
                    accent="border-blue-200 bg-blue-50/60"
                  />
                </>
              )}
              <StatCard
                label="Delivered"
                value={bnNum(totals.completed)}
                icon={CheckCircle2}
                tone="teal"
                accent="border-teal-200 bg-teal-50/60"
                href="/admin/orders?status=delivered"
              />
              <StatCard
                label="Cancelled"
                value={bnNum(totals.cancelled)}
                icon={Ban}
                tone="rose"
                accent="border-rose-200 bg-rose-50/60"
                href="/admin/orders?status=cancelled"
              />
              <StatCard
                label="Returned or refunded"
                value={bnNum(totals.other)}
                icon={Undo2}
                tone="violet"
                accent="border-violet-200 bg-violet-50/60"
                href={can(ctx, "orders.read") ? "/admin/refunds" : undefined}
              />
              {totals.incomplete !== undefined ? (
                <StatCard
                  label="Unfinished checkouts"
                  value={bnNum(totals.incomplete)}
                  icon={PhoneCall}
                  tone="cyan"
                  accent="border-cyan-200 bg-cyan-50/60"
                  href={can(ctx, "orders.read") ? "/admin/incomplete-orders" : undefined}
                  detail={totals.held ? `and ${bnNum(totals.held)} waiting for a check` : undefined}
                />
              ) : null}
            </div>
          </section>
        </>
      ) : (
        <p role="alert" className="rounded-md bg-warning/10 p-3 text-sm text-warning">
          Shop-wide totals aren&apos;t available yet. The period figures below still work.
        </p>
      )}

      <section aria-label={`Last ${d.days} days`} className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">Last {d.days} days</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon={TrendingUp}
            tone="indigo"
            label="Orders"
            value={bnNum(d.period.orders)}
            trend={change(d.period.orders, d.previous.orders)}
            detail={d.previous.orders ? "vs previous period" : undefined}
          />
          {d.money ? (
            <>
              <StatCard
                icon={Banknote}
                tone="emerald"
                label="Sales"
                value={formatBDT(d.period.revenue ?? 0)}
                trend={change(d.period.revenue ?? 0, d.previous.revenue ?? 0)}
                detail="without cancelled and returned"
              />
              {d.period.delivered_value != null ? (
                <StatCard
                  icon={CircleDollarSign}
                  tone="teal"
                  label="Revenue"
                  value={formatBDT(d.period.delivered_value)}
                  detail="delivered, minus refunds"
                />
              ) : null}
              <StatCard icon={Wallet} tone="green" label="Average order" value={aov ? formatBDT(aov) : "–"} />
            </>
          ) : (
            <>
              <StatCard label="Delivered" value={bnNum(d.period.delivered)} />
              <StatCard label="Cancelled or returned" value={bnNum(d.period.cancelled)} />
            </>
          )}
        </div>
      </section>

      {totals ? (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="rounded-xl border bg-card p-4 shadow-xs">
            <DailyChart {...chart} measure="orders" title={`Orders per ${per}`} />
          </section>
          <section className="rounded-xl border bg-card p-4 shadow-xs">
            <h2 className="mb-3 font-semibold">Orders by status (all time)</h2>
            <StatusDonut
              slices={statusGroups
                .map((g) => ({
                  label: g.label,
                  color: g.color,
                  value: {
                    pending: totals.pending,
                    confirmed: totals.confirmed ?? 0,
                    on_the_way: totals.on_the_way ?? totals.processing,
                    delivered: totals.completed,
                    returned: totals.other,
                    cancelled: totals.cancelled,
                  }[g.key],
                }))
                .filter((s) => s.label !== "Confirmed" || totals.confirmed !== undefined)}
            />
          </section>
        </div>
      ) : null}

      <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
        {d.money ? (
          <section className="rounded-xl border bg-card p-4 shadow-xs">
            <DailyChart {...chart} measure="sales" title={`Sales per ${per}`} />
          </section>
        ) : (
          <div />
        )}
        <section className="rounded-xl border bg-card p-4 shadow-xs">
          <h2 className="mb-3 font-semibold">Orders to handle</h2>
          <ul className="space-y-1 text-sm">
            {queueOrder.map((s) => {
              const n = d.queue[s] ?? 0;
              return (
                <li key={s}>
                  <Link href={`/admin/orders?status=${s}`} className="block rounded-lg px-2 py-2 hover:bg-secondary/70">
                    <span className="flex items-center justify-between">
                      <span className="flex items-center gap-2">
                        <span
                          className="size-2.5 rounded-full"
                          style={{ background: queueColor[s] }}
                          aria-hidden="true"
                        />
                        {orderStatusLabel[s]}
                      </span>
                      <span className="tabular font-semibold">{bnNum(n)}</span>
                    </span>
                    <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                      <span
                        className="block h-full rounded-full"
                        style={{ background: queueColor[s], width: `${n ? Math.max(6, (n / queueMax) * 100) : 0}%` }}
                      />
                    </span>
                  </Link>
                </li>
              );
            })}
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
          <section className="rounded-xl border bg-card shadow-xs">
            <div className="flex items-center justify-between p-4 pb-2">
              <h2 className="font-semibold">Recent orders</h2>
              <Link href="/admin/orders" className="text-sm text-primary hover:underline">
                All orders
              </Link>
            </div>
            {d.recent.length ? (
              <>
                <table className="hidden w-full text-sm sm:table">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-normal">Order ID</th>
                      <th className="px-4 py-2 font-normal">Customer</th>
                      <th className="px-4 py-2 font-normal">Status</th>
                      <th className="px-4 py-2 text-right font-normal">Total</th>
                      <th className="px-4 py-2 text-right font-normal">
                        <span className="sr-only">Action</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y border-t">
                    {d.recent.map((o) => (
                      <tr key={o.number} className="hover:bg-secondary/60">
                        <td className="px-4 py-2.5 font-medium">{displayOrderNumber(o.number)}</td>
                        <td className="px-4 py-2.5">{o.customer_name}</td>
                        <td className="px-4 py-2.5">
                          <OrderStatusBadge status={o.status} />
                        </td>
                        <td className="tabular px-4 py-2.5 text-right">{formatBDT(o.grand_total)}</td>
                        <td className="px-4 py-2.5 text-right">
                          <Link
                            href={`/admin/orders/${o.number}`}
                            className="rounded-md border px-2.5 py-1 text-xs font-medium text-primary hover:bg-secondary"
                          >
                            View order
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <ul className="divide-y border-t sm:hidden">
                  {d.recent.map((o) => (
                    <li key={o.number}>
                      <Link
                        href={`/admin/orders/${o.number}`}
                        className="block space-y-1.5 px-4 py-3 hover:bg-secondary/60"
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-medium">{displayOrderNumber(o.number)}</span>
                          <span className="tabular font-semibold">{formatBDT(o.grand_total)}</span>
                        </span>
                        <span className="flex items-center justify-between gap-2 text-sm">
                          <span className="truncate text-muted-foreground">{o.customer_name}</span>
                          <OrderStatusBadge status={o.status} />
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="p-4 text-sm text-muted-foreground">
                No orders yet. New orders appear here as soon as they&apos;re placed.
              </p>
            )}
          </section>
        ) : null}
        <section className="rounded-xl border bg-card p-4 shadow-xs">
          <h2 className="mb-3 font-semibold">Best sellers, last {bnNum(d.days)} days</h2>
          {d.top_products.length ? (
            <ol className="space-y-3 text-sm">
              {d.top_products.map((p, i) => (
                <li key={p.name} className="space-y-1">
                  <span className="flex items-center gap-2.5">
                    <span
                      className={`grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold ${
                        i === 0 ? "bg-amber-100 text-amber-800" : "bg-secondary text-muted-foreground"
                      }`}
                    >
                      {i + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                    <span className="tabular shrink-0 text-muted-foreground">{bnNum(p.units)} sold</span>
                  </span>
                  <span className="ml-[34px] block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
                    <span
                      className="block h-full rounded-full bg-primary"
                      style={{ width: `${Math.max(6, (p.units / topMax) * 100)}%` }}
                    />
                  </span>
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
        <CourierStats days={allCouriers ? null : days} baseDays={days} />
      </Suspense>
    </div>
  );
}
