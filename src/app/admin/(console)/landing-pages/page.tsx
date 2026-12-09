import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { bnDateTime, bnNum } from "@/lib/bn";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "ল্যান্ডিং পেজ" };

export default function LandingPagesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">ল্যান্ডিং পেজ</h1>
          <p className="text-sm text-muted-foreground">
            বিজ্ঞাপনের জন্য প্রতিটি পণ্যের আলাদা পেজ, অর্ডার ফর্মসহ। অর্ডার সাধারণ অর্ডারের তালিকায় আসে।
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/landing-pages/new">নতুন ল্যান্ডিং পেজ</Link>
        </Button>
      </div>
      <Suspense fallback={<Skeleton className="h-[50vh]" />}>
        <List />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  slug: string;
  title: string;
  is_published: boolean;
  updated_at: string;
  product: { name: string } | null;
};

async function List() {
  await requirePermission("marketing.read");
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("landing_pages")
    .select("id, slug, title, is_published, updated_at, product:products(name)")
    .order("updated_at", { ascending: false })
    .returns<Row[]>();
  const rows = data ?? [];
  const slugs = rows.map((r) => `landing:${r.slug}`);
  const { data: orders } = slugs.length
    ? await db.from("orders").select("attribution").in("attribution->>source", slugs)
    : { data: [] };
  const orderCount = new Map<string, number>();
  for (const o of (orders ?? []) as { attribution: { source?: string } }[]) {
    const s = o.attribution.source ?? "";
    orderCount.set(s, (orderCount.get(s) ?? 0) + 1);
  }
  return (
    <div className="overflow-x-auto rounded-lg border bg-card">
      <table className="w-full min-w-[720px] text-sm">
        <thead className="border-b text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 font-normal">পেজ</th>
            <th className="px-4 py-2.5 font-normal">পণ্য</th>
            <th className="px-4 py-2.5 font-normal">অবস্থা</th>
            <th className="px-4 py-2.5 text-right font-normal">অর্ডার</th>
            <th className="px-4 py-2.5 font-normal">হালনাগাদ</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-secondary/60">
              <td className="px-4 py-2">
                <Link href={`/admin/landing-pages/${r.id}`} className="font-medium hover:underline">
                  {r.title}
                </Link>
                <a
                  href={`/lp/${r.slug}`}
                  target="_blank"
                  rel="noreferrer"
                  className="block text-xs text-primary hover:underline"
                >
                  /lp/{r.slug}
                </a>
              </td>
              <td className="px-4 py-2">{r.product?.name ?? "–"}</td>
              <td className="px-4 py-2">
                {r.is_published ? <Badge tone="success">প্রকাশিত</Badge> : <Badge tone="neutral">খসড়া</Badge>}
              </td>
              <td className="px-4 py-2 text-right tabular-nums">{bnNum(orderCount.get(`landing:${r.slug}`) ?? 0)}</td>
              <td className="px-4 py-2 text-muted-foreground">{bnDateTime(r.updated_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted-foreground">
          এখনো কোনো ল্যান্ডিং পেজ নেই। “নতুন ল্যান্ডিং পেজ” দিয়ে শুরু করুন।
        </p>
      ) : null}
    </div>
  );
}
