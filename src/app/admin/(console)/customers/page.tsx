import type { Metadata } from "next";
import { bnNum } from "@/lib/bn";
import Link from "next/link";
import { Suspense } from "react";
import { ClearLink } from "@/components/admin/clear-link";
import { Pagination } from "@/components/store/pagination";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { segmentLabels, segmentOf, type Segment } from "@/lib/customers/segments";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Customers" };
const PER = 30;

export default function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <h1 className="text-xl font-semibold">Customers</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const segmentTone: Record<Segment, "neutral" | "success" | "warning" | "danger"> = {
  new: "neutral",
  returning: "success",
  frequent: "success",
  vip: "warning",
  inactive: "danger",
};

const sorts = {
  recent: ["last_order_at", "Last order"],
  spent: ["total_spent", "Total spent"],
  orders: ["order_count", "Most orders"],
} as const;

async function Content({ searchParams }: Pick<PageProps<"/admin/customers">, "searchParams">) {
  await requirePermission("customers.read");
  const sp = await searchParams;
  const q =
    typeof sp.q === "string"
      ? sp.q
          .trim()
          .slice(0, 60)
          .replace(/[%,()]/g, "")
      : "";
  const sort = typeof sp.sort === "string" && sp.sort in sorts ? (sp.sort as keyof typeof sorts) : "recent";
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const db = await createSupabaseServerClient();
  let query = db
    .from("customers")
    .select("id, full_name, phone, email, order_count, delivered_count, total_spent, last_order_at, is_blocked", {
      count: "exact",
    })
    .order(sorts[sort][0], { ascending: false, nullsFirst: false })
    .range((page - 1) * PER, page * PER - 1);
  if (q) {
    const phone = q.replace(/[\s-]/g, "").replace(/^\+?88/, "");
    query = /^\d{4,11}$/.test(phone)
      ? query.ilike("phone", `%${phone}%`)
      : query.or(`full_name.ilike.%${q}%,email.ilike.%${q}%`);
  }
  const { data: rows, count } = await query.throwOnError();
  return (
    <>
      <form
        key={`${q} ${sort}`}
        className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3 text-sm"
        role="search"
      >
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Search</span>
          <input
            name="q"
            defaultValue={q}
            placeholder="Name, phone or email"
            className="h-9 w-60 rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Sort by</span>
          <select name="sort" defaultValue={sort} className="h-9 rounded-md border border-input bg-background px-2">
            {Object.entries(sorts).map(([k, [, l]]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md bg-primary px-4 text-primary-foreground">
          Apply
        </button>
        <ClearLink href="/admin/customers" show={!!q || sort !== "recent"} />
      </form>
      <div role="region" aria-label="Customers" tabIndex={0} className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-normal">Customer</th>
              <th className="px-4 py-2.5 text-right font-normal">Orders</th>
              <th className="px-4 py-2.5 text-right font-normal">Delivered</th>
              <th className="px-4 py-2.5 text-right font-normal">Spent</th>
              <th className="px-4 py-2.5 font-normal">Last order</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-secondary/60">
                <td className="px-4 py-2">
                  <Link href={`/admin/customers/${c.id}`} className="font-medium hover:underline">
                    {c.full_name}
                  </Link>{" "}
                  {c.is_blocked ? <Badge tone="danger">Blocked</Badge> : null}{" "}
                  <Badge tone={segmentTone[segmentOf(c)]}>{segmentLabels[segmentOf(c)]}</Badge>
                  <span className="block text-xs text-muted-foreground">
                    {c.phone}
                    {c.email ? `, ${c.email}` : ""}
                  </span>
                </td>
                <td className="tabular px-4 py-2 text-right">{c.order_count}</td>
                <td className="tabular px-4 py-2 text-right">{c.delivered_count}</td>
                <td className="tabular px-4 py-2 text-right">{formatBDT(c.total_spent)}</td>
                <td className="px-4 py-2 text-muted-foreground">
                  {c.last_order_at
                    ? new Date(c.last_order_at).toLocaleDateString("en-GB", {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        timeZone: "Asia/Dhaka",
                      })
                    : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No customers found.</p>
        ) : null}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Total {bnNum(count ?? 0)} customers</span>
        <Pagination page={page} total={count ?? 0} perPage={PER} basePath="/admin/customers" params={sp} />
      </div>
    </>
  );
}
