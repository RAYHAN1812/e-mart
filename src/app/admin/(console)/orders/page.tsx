import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { Pagination } from "@/components/store/pagination";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getStatusCounts,
  listOrders,
  parseOrderFilters,
  paymentLabel,
  paymentStatusLabel,
  paymentMethods,
  PER_PAGE,
} from "@/lib/admin/orders";
import { requirePermission } from "@/lib/auth/session";
import { bnNum } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { orderStatuses, orderStatusLabel } from "@/lib/order-status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "অর্ডার" };

export default function OrdersPage({ searchParams }: PageProps<"/admin/orders">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <h1 className="text-xl font-semibold">অর্ডার</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Orders searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const when = (iso: string) =>
  new Date(iso).toLocaleString("bn-BD", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  });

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
      <nav aria-label="অর্ডারের অবস্থা" className="-mx-1 flex gap-1 overflow-x-auto pb-1">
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
            {s ? orderStatusLabel[s] : "সব"}{" "}
            <span className="tabular opacity-70">{bnNum(s ? (counts[s] ?? 0) : all)}</span>
          </Link>
        ))}
      </nav>

      <form className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3 text-sm" role="search">
        {f.status ? <input type="hidden" name="status" value={f.status} /> : null}
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">খুঁজুন</span>
          <input
            name="q"
            defaultValue={f.q}
            placeholder="অর্ডার নম্বর, নাম বা ফোন"
            className="h-9 w-64 rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">পেমেন্ট</span>
          <select
            name="method"
            defaultValue={f.method ?? ""}
            className="h-9 rounded-md border border-input bg-background px-2"
          >
            <option value="">যেকোনো</option>
            {paymentMethods.map((m) => (
              <option key={m} value={m}>
                {paymentLabel[m]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">থেকে</span>
          <input
            type="date"
            name="from"
            defaultValue={f.from}
            className="h-9 rounded-md border border-input bg-background px-2"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">পর্যন্ত</span>
          <input
            type="date"
            name="to"
            defaultValue={f.to}
            className="h-9 rounded-md border border-input bg-background px-2"
          />
        </label>
        <button type="submit" className="h-9 rounded-md bg-primary px-4 text-primary-foreground">
          প্রয়োগ করুন
        </button>
        {f.q || f.method || f.from || f.to ? (
          <Link href={tab(f.status)} className="h-9 px-2 leading-9 text-muted-foreground hover:text-foreground">
            মুছে ফেলুন
          </Link>
        ) : null}
      </form>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          অর্ডার লোড করা যায়নি: {error}
        </p>
      ) : null}

      <ul className="divide-y rounded-lg border bg-card text-sm md:hidden">
        {rows.map((o) => (
          <li key={o.id}>
            <Link href={`/admin/orders/${o.number}`} className="block space-y-1.5 p-3 active:bg-secondary/60">
              <span className="flex items-center justify-between gap-2">
                <span className="font-medium">{o.number}</span>
                <OrderStatusBadge status={o.status} />
              </span>
              <span className="flex items-center justify-between gap-2">
                <span className="min-w-0 truncate">{o.customer_name}</span>
                <span className="tabular shrink-0 font-medium">{formatBDT(o.grand_total)}</span>
              </span>
              <span className="block text-xs text-muted-foreground">
                {o.phone}, {o.district}, {paymentLabel[o.payment_method] ?? o.payment_method},{" "}
                {paymentStatusLabel[o.payment_status] ?? o.payment_status}
              </span>
              <span className="block text-xs text-muted-foreground">{when(o.placed_at)}</span>
            </Link>
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="p-8 text-center text-muted-foreground">এই ফিল্টারে কোনো অর্ডার নেই।</li>
        ) : null}
      </ul>

      <div className="hidden overflow-x-auto rounded-lg border bg-card md:block">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-normal">অর্ডার</th>
              <th className="px-4 py-2.5 font-normal">অর্ডারের সময়</th>
              <th className="px-4 py-2.5 font-normal">গ্রাহক</th>
              <th className="px-4 py-2.5 font-normal">পেমেন্ট</th>
              <th className="px-4 py-2.5 font-normal">অবস্থা</th>
              <th className="px-4 py-2.5 text-right font-normal">মোট</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((o) => (
              <tr key={o.id} className="hover:bg-secondary/60">
                <td className="px-4 py-2.5">
                  <Link href={`/admin/orders/${o.number}`} className="font-medium hover:underline">
                    {o.number}
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-muted-foreground">{when(o.placed_at)}</td>
                <td className="px-4 py-2.5">
                  {o.customer_name}
                  <span className="block text-xs text-muted-foreground">
                    {o.phone}, {o.district}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  {paymentLabel[o.payment_method] ?? o.payment_method}
                  <span className="block text-xs text-muted-foreground">
                    {paymentStatusLabel[o.payment_status] ?? o.payment_status}
                  </span>
                </td>
                <td className="px-4 py-2.5">
                  <OrderStatusBadge status={o.status} />
                </td>
                <td className="tabular px-4 py-2.5 text-right">{formatBDT(o.grand_total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">এই ফিল্টারে কোনো অর্ডার নেই।</p>
        ) : null}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>
          মোট {bnNum(total)}টি অর্ডার
        </span>
        <Pagination page={f.page} total={total} perPage={PER_PAGE} basePath="/admin/orders" params={sp} />
      </div>
    </>
  );
}
