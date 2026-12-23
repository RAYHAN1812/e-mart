import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Banknote, CircleDollarSign, Download, ShoppingBag, Wallet } from "lucide-react";
import { field, submitBtn } from "@/components/admin/action-form";
import { DailyChart } from "@/components/admin/daily-chart";
import { FiguresTable } from "@/components/admin/figures-table";
import { StatCard } from "@/components/admin/stat-card";
import { Skeleton } from "@/components/ui/skeleton";
import {
  chartPoints,
  needsUpdate,
  periodText,
  presets,
  productSorts,
  readPeriod,
  readSort,
  reportFigures,
  share,
  timeSpan,
  type Period,
  type Preset,
  type ReportProducts,
  type ReportSummary,
} from "@/lib/admin/reports";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnNum, countOf } from "@/lib/bn";
import { courierName, summariseCouriers, type CourierRow } from "@/lib/couriers/stats";
import { formatBDT } from "@/lib/money";
import { payMethod } from "@/lib/payment-labels";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Reports" };

const PAGE = 25;
const box = "rounded-xl border bg-card p-4 shadow-xs";
const small = "grid gap-1 text-xs text-muted-foreground";
const head = "p-2 text-right font-medium first:pl-0 last:pr-0";
const cell = "tabular p-2 text-right first:pl-0 last:pr-0";
const fileLink =
  "inline-flex h-9 items-center gap-1.5 rounded-md border bg-card px-3 text-sm font-medium hover:bg-secondary";

export default function ReportsPage({ searchParams }: PageProps<"/admin/reports">) {
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reports</h1>
        <p className="text-sm text-muted-foreground">Orders, sales, products and delivery for any period</p>
      </div>
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <Reports searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Reports({ searchParams }: Pick<PageProps<"/admin/reports">, "searchParams">) {
  const ctx = await requirePermission("reports.read");
  const q = await searchParams;
  const period = readPeriod(q);
  const find = typeof q.find === "string" ? q.find.trim().slice(0, 80) : "";
  const sort = readSort(q.sort);
  const page = Math.max(1, Math.trunc(Number(q.page)) || 1);
  const key = `${period.from} ${period.to}`;
  const wait = (h: string) => <Skeleton className={cn("w-full rounded-xl", h)} />;
  return (
    <>
      <Filters period={period} />
      {period.shortened ? (
        <p className="rounded-md bg-warning/10 p-3 text-sm text-warning">
          A report covers up to two years, so this one starts on the first day it can show.
        </p>
      ) : null}
      <Suspense key={`summary ${key}`} fallback={wait("h-[60vh]")}>
        <Summary period={period} />
      </Suspense>
      <Suspense key={`products ${key} ${find} ${sort} ${page}`} fallback={wait("h-96")}>
        <Products period={period} find={find} sort={sort} page={page} />
      </Suspense>
      <Suspense key={`couriers ${key}`} fallback={wait("h-40")}>
        <Couriers period={period} />
      </Suspense>
      <section className={cn(box, "space-y-3")}>
        <h2 className="font-semibold">Download for Excel</h2>
        <div className="flex flex-wrap gap-2">
          {(["days", "products", "couriers"] as const).map((what) => (
            <a key={what} download className={fileLink} href={`/admin/export/reports?what=${what}&${dates(period)}`}>
              <Download className="size-4" aria-hidden="true" />
              {{ days: "Orders and sales per day", products: "All products", couriers: "Couriers" }[what]}
            </a>
          ))}
          {can(ctx, "orders.read") ? (
            <a download className={fileLink} href={`/admin/export/orders?${dates(period)}`}>
              <Download className="size-4" aria-hidden="true" />
              Order list with customers
            </a>
          ) : null}
        </div>
        {can(ctx, "orders.read") ? (
          <p className="text-xs text-muted-foreground">
            The order list holds names, phone numbers and addresses. Keep it private and delete it when you are done.
            Every download of it is written in the audit log.
          </p>
        ) : null}
      </section>
      <HowCounted />
    </>
  );
}

const dates = (p: Period) => `from=${p.from}&to=${p.to}`;

function Filters({ period }: { period: Period }) {
  return (
    <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
      <nav aria-label="Period" className="flex flex-wrap gap-1 rounded-xl border bg-card p-1 text-sm shadow-xs">
        {(Object.keys(presets) as Preset[])
          // Number-like keys come first in an object; "Today" belongs in front of them.
          .sort((a, b) => Number(b === "today") - Number(a === "today"))
          .map((p) => (
            <Link
              key={p}
              href={`/admin/reports?range=${p}`}
              aria-current={p === period.preset ? "true" : undefined}
              className={cn(
                "rounded-lg px-3 py-1.5",
                p === period.preset ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
              )}
            >
              {presets[p]}
            </Link>
          ))}
      </nav>
      <form key={period.from + period.to} className="flex flex-wrap items-end gap-2">
        <label className={small}>
          From
          <input type="date" name="from" defaultValue={period.from} required className={field} />
        </label>
        <label className={small}>
          To
          <input type="date" name="to" defaultValue={period.to} required className={field} />
        </label>
        <button type="submit" className={submitBtn}>
          Show
        </button>
      </form>
    </div>
  );
}

function Problem({ error, what }: { error: { code?: string }; what: string }) {
  return (
    <p role="alert" className={cn(box, "text-sm text-destructive")}>
      {needsUpdate(error)
        ? `${what} will show here after the next database update.`
        : `${what} couldn't load. Refresh to try again.`}
    </p>
  );
}

async function Summary({ period }: { period: Period }) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("report_summary", { p_from: period.from, p_to: period.to });
  if (error) return <Problem error={error} what="Orders and sales" />;
  const s = data as ReportSummary;
  const f = reportFigures(s);
  const chart = chartPoints(s.days);
  const per = chart.unit.toLowerCase();
  const text = periodText(period);
  if (!f.all.orders)
    return (
      <>
        <p className={cn(box, "py-10 text-center text-sm text-muted-foreground")}>
          No orders were placed in this period ({text}). Choose another one above.
        </p>
        <Unfinished s={s} />
      </>
    );
  return (
    <>
      <section aria-label="Main figures" className="space-y-2">
        <h2 className="text-sm font-semibold text-muted-foreground">{text}</h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard
            icon={ShoppingBag}
            tone="indigo"
            label="Orders placed"
            value={bnNum(f.all.orders)}
            detail={`${bnNum(f.sales.orders)} count as sales`}
          />
          <StatCard
            icon={Banknote}
            tone="emerald"
            label="Sales"
            value={formatBDT(f.sales.value)}
            detail="without cancelled and returned"
          />
          <StatCard
            icon={CircleDollarSign}
            tone="teal"
            label="Revenue"
            value={formatBDT(f.revenue)}
            detail={s.refunded ? `delivered, minus ${formatBDT(s.refunded)} refunded` : "delivered orders only"}
          />
          <StatCard
            icon={Wallet}
            tone="green"
            label="Average order"
            value={f.average === null ? "–" : formatBDT(Math.round(f.average / 100) * 100)}
            detail="sales ÷ orders in it"
          />
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className={box}>
          <DailyChart {...chart} measure="orders" title={`Orders per ${per}`} />
        </section>
        <section className={box}>
          <DailyChart {...chart} measure="sales" title={`Sales per ${per}`} />
        </section>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className={box}>
          <h2 className="mb-3 font-semibold">Where the orders are now</h2>
          <div className="mb-3 flex h-2.5 gap-0.5 overflow-hidden rounded-full" aria-hidden="true">
            {f.groups.map((g) =>
              g.orders ? <span key={g.key} style={{ background: g.color, flexGrow: g.orders }} /> : null,
            )}
          </div>
          <table className="w-full text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th className={cn(head, "text-left")}>Status</th>
                <th className={head}>Orders</th>
                <th className={head}>Share</th>
                <th className={head}>Order value</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {f.groups.map((g) => (
                <tr key={g.key}>
                  <td className="py-2 pr-2">
                    <span className="flex items-center gap-2">
                      <span
                        className="size-2.5 shrink-0 rounded-sm"
                        style={{ background: g.color }}
                        aria-hidden="true"
                      />
                      {g.label}
                    </span>
                  </td>
                  <td className={cell}>{bnNum(g.orders)}</td>
                  <td className={cn(cell, "text-muted-foreground")}>{share(g.orders, f.all.orders)}</td>
                  <td className={cell}>{formatBDT(g.value)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t font-semibold">
              <tr>
                <td className="py-2 pr-2">All orders</td>
                <td className={cell}>{bnNum(f.all.orders)}</td>
                <td className={cell} />
                <td className={cell}>{formatBDT(f.all.value)}</td>
              </tr>
            </tfoot>
          </table>
        </section>
        <section className={box}>
          <h2 className="mb-3 font-semibold">How they pay</h2>
          <table className="w-full text-sm">
            <thead className="border-b text-xs text-muted-foreground">
              <tr>
                <th className={cn(head, "text-left")}>Method</th>
                <th className={head}>Orders</th>
                <th className={head}>Sales</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {s.methods.map((m) => (
                <tr key={m.method}>
                  <td className="py-2 pr-2">{payMethod(m.method)}</td>
                  <td className={cell}>{bnNum(m.orders)}</td>
                  <td className={cell}>{formatBDT(m.sales)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-3 text-xs text-muted-foreground">
            Delivery charges on delivered orders: {formatBDT(s.delivery_charges)}. They are part of the revenue above.
          </p>
        </section>
      </div>

      <Delivery s={s} />
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Unfinished s={s} />
        <Checks s={s} />
      </div>
    </>
  );
}

function Fact({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="tabular text-lg font-semibold">{value}</dd>
      {note ? <dd className="text-xs text-muted-foreground">{note}</dd> : null}
    </div>
  );
}

function Delivery({ s }: { s: ReportSummary }) {
  const { speed } = s;
  return (
    <section className={cn(box, "space-y-4")}>
      <h2 className="font-semibold">Delivery</h2>
      <dl className="grid gap-4 sm:grid-cols-3">
        <Fact label="Half of the orders were confirmed within" value={timeSpan(speed.confirm_hours)} />
        <Fact
          label="Half of the delivered orders arrived within"
          value={timeSpan(speed.days_to_arrive === null ? null : speed.days_to_arrive * 24)}
        />
        <Fact
          label="Arrived by the last promised day"
          value={share(speed.in_time, speed.arrived)}
          note={speed.arrived ? `${bnNum(speed.in_time)} of ${countOf(speed.arrived, "delivered order")}` : undefined}
        />
      </dl>
      <FiguresTable
        rows={s.zones}
        rowKey={(z) => z.name}
        first="Delivery area"
        name={(z) => z.name}
        columns={[
          { label: "Orders", value: (z) => bnNum(z.orders) },
          { label: "Delivered", value: (z) => bnNum(z.delivered) },
          { label: "Returned", value: (z) => bnNum(z.returned) },
          { label: "Usual time", value: (z) => timeSpan(z.days_to_arrive === null ? null : z.days_to_arrive * 24) },
          { label: "In time", value: (z) => share(z.in_time, z.arrived) },
        ]}
      />
      <p className="text-xs text-muted-foreground">
        Times run from the moment of ordering to the moment the order was marked delivered here.
      </p>
    </section>
  );
}

function Unfinished({ s }: { s: ReportSummary }) {
  const u = s.unfinished;
  return (
    <section className={cn(box, "space-y-3")}>
      <h2 className="font-semibold">Unfinished checkouts</h2>
      <dl className="grid grid-cols-3 gap-4">
        <Fact
          label="Still open"
          value={bnNum(u.open)}
          note={u.open ? `${formatBDT(u.open_value)} in carts` : undefined}
        />
        <Fact label="Turned into an order by staff" value={bnNum(u.recovered)} />
        <Fact label="Closed by staff" value={bnNum(u.dismissed)} />
      </dl>
      <p className="text-xs text-muted-foreground">
        People who typed a phone number at checkout and left. They are not orders and not part of any figure above.
      </p>
    </section>
  );
}

function Checks({ s }: { s: ReportSummary }) {
  const c = s.checks;
  if (!c) return null;
  const all = c.passed + c.waiting + c.approved + c.rejected;
  const outcome = (key: "pass" | "hold", label: string) => {
    const r = c.results[key];
    return r ? (
      <li>
        {label}: {countOf(r.orders, "order")}, {bnNum(r.delivered)} delivered, {bnNum(r.lost)} cancelled or returned
      </li>
    ) : null;
  };
  return (
    <section className={cn(box, "space-y-3")}>
      <h2 className="font-semibold">Delivery-history checks at checkout</h2>
      {all ? (
        <>
          <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Fact label="Passed" value={bnNum(c.passed)} />
            <Fact label="Waiting for you" value={bnNum(c.waiting)} />
            <Fact label="Approved by staff" value={bnNum(c.approved)} />
            <Fact label="Rejected by staff" value={bnNum(c.rejected)} />
          </dl>
          <ul className="space-y-1 text-xs text-muted-foreground">
            {outcome("pass", "Orders that passed")}
            {outcome("hold", "Orders approved after a hold")}
            {c.steadfast_down || c.fraudchecker_down ? (
              <li>
                Couldn&apos;t be reached: Steadfast {bnNum(c.steadfast_down)} times, FraudChecker{" "}
                {bnNum(c.fraudchecker_down)} times.
              </li>
            ) : null}
          </ul>
        </>
      ) : (
        <p className="text-sm text-muted-foreground">
          No checkout was checked in this period. The check can be turned on in Settings.
        </p>
      )}
    </section>
  );
}

async function Products({
  period,
  find,
  sort,
  page,
}: {
  period: Period;
  find: string;
  sort: ReturnType<typeof readSort>;
  page: number;
}) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("report_products", {
    p_from: period.from,
    p_to: period.to,
    p_search: find,
    p_sort: sort,
    p_limit: PAGE,
    p_offset: (page - 1) * PAGE,
  });
  if (error) return <Problem error={error} what="Product figures" />;
  const { rows, total, unsold } = data as ReportProducts;
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const href = (n: number) => {
    const p = new URLSearchParams({ from: period.from, to: period.to, sort, page: String(n) });
    if (find) p.set("find", find);
    return `/admin/reports?${p}#products`;
  };
  return (
    <section id="products" className={cn(box, "scroll-mt-20 space-y-3")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-semibold">Products</h2>
          <p className="text-xs text-muted-foreground">
            After discounts, without delivery charges.
            {unsold ? ` ${countOf(unsold, "product")} on sale ${unsold === 1 ? "was" : "were"} not ordered.` : ""}
          </p>
        </div>
        <form key={find + sort} action="/admin/reports#products" className="flex flex-wrap items-end gap-2">
          <input type="hidden" name="from" value={period.from} />
          <input type="hidden" name="to" value={period.to} />
          <label className={small}>
            Product name
            <input type="search" name="find" defaultValue={find} maxLength={80} className={field} />
          </label>
          <label className={small}>
            Order by
            <select name="sort" defaultValue={sort} className={field}>
              {Object.entries(productSorts).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className={submitBtn}>
            Show
          </button>
        </form>
      </div>
      {rows.length ? (
        <FiguresTable
          rows={rows}
          rowKey={(p) => p.id ?? p.name}
          first="Product"
          name={(p) => (
            <>
              {p.id ? (
                <Link href={`/admin/products/${p.id}`} className="line-clamp-2 hover:underline">
                  {p.name}
                </Link>
              ) : (
                <span className="line-clamp-2">{p.name}</span>
              )}
              {p.status !== "active" ? (
                <span className="text-xs font-normal text-muted-foreground">
                  {{ draft: "Draft", archived: "Archived", deleted: "Deleted product" }[p.status]}
                </span>
              ) : null}
            </>
          )}
          columns={[
            { label: "Orders", value: (p) => bnNum(p.orders) },
            { label: "Sold", value: (p) => bnNum(p.pieces) },
            { label: "Sales", value: (p) => formatBDT(p.sales) },
            { label: "Delivered", value: (p) => bnNum(p.delivered) },
            { label: "Revenue", value: (p) => formatBDT(p.revenue) },
            { label: "Cancelled", value: (p) => bnNum(p.cancelled) },
            { label: "Returned", value: (p) => bnNum(p.returned) },
          ]}
        />
      ) : (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {find ? `No product name contains “${find}”.` : "There are no products on this page."}
        </p>
      )}
      {pages > 1 ? (
        <nav aria-label="Product pages" className="flex items-center justify-between text-sm">
          {page > 1 ? (
            <Link href={href(page - 1)} className="font-medium text-primary hover:underline">
              Previous
            </Link>
          ) : (
            <span />
          )}
          <span className="text-muted-foreground">
            Page {bnNum(page)} of {bnNum(pages)}
          </span>
          {page < pages ? (
            <Link href={href(page + 1)} className="font-medium text-primary hover:underline">
              Next
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
    </section>
  );
}

async function Couriers({ period }: { period: Period }) {
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("report_couriers", { p_from: period.from, p_to: period.to });
  if (error) return <Problem error={error} what="Courier figures" />;
  const { couriers, bookingFailed } = summariseCouriers(data as CourierRow[]);
  const percent = (n: number | null) => (n === null ? "–" : `${n}%`);
  return (
    <section className={cn(box, "space-y-3")}>
      <div>
        <h2 className="font-semibold">Couriers</h2>
        <p className="text-xs text-muted-foreground">
          Parcels booked in this period, with the status last saved here. Delivered and came back (returned or
          cancelled) are shares of the finished parcels.
        </p>
      </div>
      {couriers.length ? (
        <FiguresTable
          rows={couriers}
          rowKey={(c) => c.courier}
          first="Courier"
          name={(c) => courierName(c.courier)}
          columns={[
            { label: "Parcels", value: (c) => bnNum(c.total) },
            { label: "Finished", value: (c) => bnNum(c.finished) },
            { label: "Delivered", value: (c) => percent(c.successRate) },
            { label: "Came back", value: (c) => percent(c.returnRate) },
            { label: "Average time", value: (c) => timeSpan(c.deliveryHours) },
            { label: "Cash to collect", value: (c) => formatBDT(c.codValue) },
          ]}
        />
      ) : (
        <p className="py-4 text-sm text-muted-foreground">No parcels were booked in this period.</p>
      )}
      {bookingFailed ? (
        <p className="text-xs text-muted-foreground">
          {countOf(bookingFailed, "booking")} refused by a courier {bookingFailed === 1 ? "is" : "are"} left out.
        </p>
      ) : null}
    </section>
  );
}

function HowCounted() {
  const rows: [string, string][] = [
    [
      "Sales",
      "Orders placed in the period that were not cancelled, returned or refunded, with their delivery charge. An order on its way can still come back, so recent sales can go down.",
    ],
    [
      "Revenue",
      "The part of the sales that was delivered, minus refunds already paid back. A cash on delivery order counts once it is delivered, also while the courier still holds the money.",
    ],
    ["Average order", "Sales divided by the number of orders that count as sales."],
    ["Period", "An order belongs to the day it was placed, in Bangladesh time, whenever it is delivered."],
    ["Not included", "What products cost you, courier charges and advertising. These figures are not profit."],
  ];
  return (
    <section className={box}>
      <h2 className="mb-3 font-semibold">How these figures are counted</h2>
      <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[8rem_1fr]">
        {rows.map(([term, text]) => (
          <div key={term} className="contents">
            <dt className="font-medium">{term}</dt>
            <dd className="text-muted-foreground">{text}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
