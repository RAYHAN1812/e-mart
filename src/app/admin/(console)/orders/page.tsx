import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ClearLink } from "@/components/admin/clear-link";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { Pagination } from "@/components/store/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getStatusCounts,
  listOrders,
  parseOrderFilters,
  paymentLabel,
  paymentMethods,
  PER_PAGE,
} from "@/lib/admin/orders";
import { requirePermission } from "@/lib/auth/session";
import { bnNum, countOf } from "@/lib/bn";
import { orderStatuses, orderStatusLabel } from "@/lib/order-status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Orders" };

export default function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <h1 className="text-xl font-semibold">Orders</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Orders({ searchParams }: Pick<PageProps<"/admin/orders">, "searchParams">) {
  await requirePermission("orders.read");
  const sp = await searchParams;
  const f = parseOrderFilters(sp);
  const [{ rows, total, error }, counts] = await Promise.all([listOrders(f), getStatusCounts()]);
  const all = Object.values(counts).reduce((a, b) => a + b, 0);
  const tab = (status?: string) => {
    const q = new URLSearchParams(
      Object.entries({ ...sp, status, page: undefined }).filter(([, v]) => typeof v === "string") as [string, string][],
    );
    return `/admin/orders${q.size ? `?${q}` : ""}`;
  };

  return (
    <>
      <nav aria-label="Order status" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
        {[undefined, ...orderStatuses].map((s) => (
          <Link
            key={s ?? "all"}
            href={tab(s)}
            aria-current={f.status === s ? "page" : undefined}
            className={cn(
              "shrink-0 rounded-md px-3 py-1.5 text-sm",
              f.status === s ? "bg-primary text-primary-foreground" : "hover:bg-secondary",
            )}
          >
            {s ? orderStatusLabel[s] : "All"}{" "}
            <span className="tabular opacity-70">{bnNum(s ? (counts[s] ?? 0) : all)}</span>
          </Link>
        ))}
      </nav>

      {/* The key fills the fields again when a link changes the filters. */}
      <form
        key={JSON.stringify(f)}
        className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3 text-sm"
        role="search"
      >
        {f.status ? <input type="hidden" name="status" value={f.status} /> : null}
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Search</span>
          <input
            name="q"
            defaultValue={f.q}
            placeholder="Order number, name or phone"
            className="h-9 w-64 rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Payment</span>
          <select
            name="method"
            defaultValue={f.method ?? ""}
            className="h-9 rounded-md border border-input bg-background px-2"
          >
            <option value="">Any</option>
            {paymentMethods.map((m) => (
              <option key={m} value={m}>
                {paymentLabel[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">From</span>
          <input
            type="date"
            name="from"
            defaultValue={f.from}
            className="h-9 rounded-md border border-input bg-background px-2"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">To</span>
          <input
            type="date"
            name="to"
            defaultValue={f.to}
            className="h-9 rounded-md border border-input bg-background px-2"
          />
        </label>
        <button type="submit" className="h-9 rounded-md bg-primary px-4 text-primary-foreground">
          Apply
        </button>
        <ClearLink
          href={f.status ? `/admin/orders?status=${f.status}` : "/admin/orders"}
          show={!!(f.q || f.method || f.from || f.to)}
        />
      </form>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          Couldn’t load orders: {error}
        </p>
      ) : null}

      {/* The list stays short on purpose: order, customer, status and View. Everything else is on the order page. */}
      <div className="overflow-hidden rounded-lg border bg-card">
        <table className="w-full text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2.5 font-normal sm:px-4">Order ID</th>
              <th className="px-3 py-2.5 font-normal sm:px-4">Customer</th>
              <th className="hidden px-4 py-2.5 font-normal sm:table-cell">Status</th>
              <th className="px-3 py-2.5 text-right font-normal sm:px-4">
                <span className="sr-only">Open</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((o) => (
              <tr key={o.id} className="hover:bg-secondary/60">
                <td className="px-3 py-2.5 font-medium whitespace-nowrap sm:px-4">
                  <Link href={`/admin/orders/${o.number}`} className="hover:underline">
                    {displayOrderNumber(o.number)}
                  </Link>
                </td>
                <td className="px-3 py-2.5 sm:px-4">
                  <span className="line-clamp-1 break-all">{o.customer_name}</span>
                  <span className="mt-1 block sm:hidden">
                    <OrderStatusBadge status={o.status} />
                  </span>
                </td>
                <td className="hidden px-4 py-2.5 sm:table-cell">
                  <OrderStatusBadge status={o.status} />
                </td>
                <td className="px-3 py-2.5 text-right sm:px-4">
                  <Link
                    href={`/admin/orders/${o.number}`}
                    className="inline-flex h-9 items-center rounded-md bg-primary px-4 font-medium text-primary-foreground hover:bg-primary/90"
                    aria-label={`View order ${displayOrderNumber(o.number)}`}
                  >
                    View
                  </Link>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No orders match these filters.</p>
        ) : null}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Total {countOf(total, "order")}</span>
        <Pagination page={f.page} total={total} perPage={PER_PAGE} basePath="/admin/orders" params={sp} />
      </div>
    </>
  );
}
