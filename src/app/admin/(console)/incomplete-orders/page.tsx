import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Pagination } from "@/components/store/pagination";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { areaLabel, districtLabel } from "@/lib/bd-locations";
import { bnDateTime, bnNum } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { draftStatus } from "./status";

export const metadata: Metadata = { title: "অসম্পূর্ণ অর্ডার" };
const PER = 30;

export default function IncompleteOrdersPage({ searchParams }: PageProps<"/admin/incomplete-orders">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">অসম্পূর্ণ অর্ডার</h1>
        <p className="text-sm text-muted-foreground">
          যারা চেকআউট বা ল্যান্ডিং পেজে তথ্য দিয়েছেন কিন্তু অর্ডার শেষ করেননি। কল করে অর্ডারটি সম্পন্ন করুন।
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  customer_name: string | null;
  phone: string | null;
  district: string | null;
  area: string | null;
  address_line: string | null;
  items: unknown[];
  subtotal: number;
  source: string;
  status: keyof typeof draftStatus;
  updated_at: string;
};

async function Content({ searchParams }: Pick<PageProps<"/admin/incomplete-orders">, "searchParams">) {
  await requirePermission("orders.read");
  const sp = await searchParams;
  const status = typeof sp.status === "string" && sp.status in draftStatus ? sp.status : "open";
  const q =
    typeof sp.q === "string"
      ? sp.q
          .trim()
          .slice(0, 40)
          .replace(/[%,()]/g, "")
      : "";
  const page = Math.max(1, Math.min(1000, Number(sp.page) || 1));
  const db = await createSupabaseServerClient();
  let query = db
    .from("checkout_drafts")
    .select("id, customer_name, phone, district, area, address_line, items, subtotal, source, status, updated_at", {
      count: "exact",
    })
    .eq("status", status)
    .order("updated_at", { ascending: false })
    .range((page - 1) * PER, page * PER - 1);
  if (q) query = /^\+?\d{3,}$/.test(q) ? query.ilike("phone", `%${q}%`) : query.ilike("customer_name", `%${q}%`);
  const { data, count } = await query.returns<Row[]>();
  const rows = data ?? [];

  return (
    <>
      <form className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3 text-sm" role="search">
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">খুঁজুন</span>
          <input
            name="q"
            defaultValue={q}
            placeholder="নাম বা ফোন"
            className="h-9 w-56 rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">অবস্থা</span>
          <select name="status" defaultValue={status} className="h-9 rounded-md border border-input bg-background px-2">
            {Object.entries(draftStatus).map(([k, [l]]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md bg-primary px-4 text-primary-foreground">
          দেখুন
        </button>
      </form>
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full min-w-[820px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-normal">গ্রাহক</th>
              <th className="px-4 py-2.5 font-normal">ঠিকানা</th>
              <th className="px-4 py-2.5 text-right font-normal">পণ্য</th>
              <th className="px-4 py-2.5 font-normal">উৎস</th>
              <th className="px-4 py-2.5 font-normal">শেষ হালনাগাদ</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-secondary/60">
                <td className="px-4 py-2">
                  <Link href={`/admin/incomplete-orders/${r.id}`} className="font-medium hover:underline">
                    {r.customer_name || "নাম দেননি"}
                  </Link>
                  {r.phone ? (
                    <a href={`tel:${r.phone}`} className="block text-xs text-primary hover:underline">
                      {r.phone}
                    </a>
                  ) : (
                    <span className="block text-xs text-muted-foreground">ফোন দেননি</span>
                  )}
                </td>
                <td className="max-w-64 px-4 py-2 text-muted-foreground">
                  <span className="line-clamp-2">
                    {[
                      r.address_line,
                      r.area && r.district ? areaLabel(r.district, r.area) : r.area,
                      r.district ? districtLabel(r.district) : null,
                    ]
                      .filter(Boolean)
                      .join(", ") || "–"}
                  </span>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">
                  {bnNum(r.items.length)}টি
                  <span className="block text-xs text-muted-foreground">{formatBDT(r.subtotal)}</span>
                </td>
                <td className="px-4 py-2">
                  <Badge tone="neutral">
                    {r.source.startsWith("landing:") ? `ল্যান্ডিং: ${r.source.slice(8)}` : "চেকআউট"}
                  </Badge>
                </td>
                <td className="px-4 py-2 text-muted-foreground">{bnDateTime(r.updated_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">এই অবস্থায় কোনো অসম্পূর্ণ অর্ডার নেই।</p>
        ) : null}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>মোট {bnNum(count ?? 0)}টি</span>
        <Pagination page={page} total={count ?? 0} perPage={PER} basePath="/admin/incomplete-orders" params={sp} />
      </div>
    </>
  );
}
