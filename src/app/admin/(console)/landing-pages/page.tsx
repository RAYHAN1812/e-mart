import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnDateTime, bnNum } from "@/lib/bn";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { duplicateLandingPage } from "./actions";

export const metadata: Metadata = { title: "Landing pages" };

export default function LandingPagesPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Landing pages</h1>
          <p className="text-sm text-muted-foreground">
            Build high-converting ad landing pages with rich text, countdown timers, feature cards, showcase galleries,
            and pax pricing tiers.
          </p>
        </div>
        <Button asChild>
          <Link href="/admin/landing-pages/new">New landing page</Link>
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
  view_count?: number;
  config?: { pricing?: { mode?: string } } | null;
  product: { name: string } | null;
};

async function List() {
  const ctx = await requirePermission("marketing.read");
  const canWrite = can(ctx, "marketing.write");
  const db = await createSupabaseServerClient();

  let rows: Row[] = [];
  const withCfg = await db
    .from("landing_pages")
    .select("id, slug, title, is_published, updated_at, view_count, config, product:products(name)")
    .order("updated_at", { ascending: false })
    .returns<Row[]>();

  if (withCfg.error && withCfg.error.message.includes("config")) {
    const legacy = await db
      .from("landing_pages")
      .select("id, slug, title, is_published, updated_at, view_count, product:products(name)")
      .order("updated_at", { ascending: false })
      .returns<Row[]>();
    rows = legacy.data ?? [];
  } else {
    rows = withCfg.data ?? [];
  }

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
      <table className="w-full min-w-[780px] text-sm">
        <thead className="border-b text-left text-xs text-muted-foreground">
          <tr>
            <th className="px-4 py-2.5 font-normal">Page</th>
            <th className="px-4 py-2.5 font-normal">Product</th>
            <th className="px-4 py-2.5 font-normal">Pricing</th>
            <th className="px-4 py-2.5 font-normal">Status</th>
            <th className="px-4 py-2.5 text-right font-normal">Views</th>
            <th className="px-4 py-2.5 text-right font-normal">Orders</th>
            <th className="px-4 py-2.5 font-normal">Updated</th>
            <th className="px-4 py-2.5 text-right font-normal">Actions</th>
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => {
            const count = orderCount.get(`landing:${r.slug}`) ?? 0;
            const views = Number(r.view_count ?? 0);
            const pricingMode = r.config?.pricing?.mode === "pax" ? "Pax Tiers" : "Regular";
            return (
              <tr key={r.id} className="hover:bg-secondary/60">
                <td className="px-4 py-2.5">
                  <Link href={`/admin/landing-pages/${r.id}`} className="font-medium hover:underline">
                    {r.title}
                  </Link>
                  <a
                    href={r.is_published ? `/lp/${r.slug}` : `/lp/${r.slug}?preview=1`}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-xs text-primary hover:underline"
                  >
                    /lp/{r.slug}
                  </a>
                </td>
                <td className="px-4 py-2.5">{r.product?.name ?? "–"}</td>
                <td className="px-4 py-2.5">
                  <Badge tone={pricingMode === "Pax Tiers" ? "info" : "neutral"}>{pricingMode}</Badge>
                </td>
                <td className="px-4 py-2.5">
                  {r.is_published ? <Badge tone="success">Active</Badge> : <Badge tone="neutral">Draft</Badge>}
                </td>
                <td className="px-4 py-2.5 text-right text-muted-foreground tabular-nums">{bnNum(views)}</td>
                <td className="px-4 py-2.5 text-right font-medium tabular-nums">{bnNum(count)}</td>
                <td className="px-4 py-2.5 text-muted-foreground">{bnDateTime(r.updated_at)}</td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center justify-end gap-1.5">
                    <Button asChild variant="outline" size="sm" className="h-7 text-xs">
                      <Link href={`/admin/landing-pages/${r.id}`}>Edit</Link>
                    </Button>
                    {canWrite ? (
                      <form action={duplicateLandingPage}>
                        <input type="hidden" name="id" value={r.id} />
                        <Button type="submit" variant="ghost" size="sm" className="h-7 text-xs">
                          Copy
                        </Button>
                      </form>
                    ) : null}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {rows.length === 0 ? (
        <p className="p-8 text-center text-sm text-muted-foreground">
          No landing pages yet. Start with “New landing page”.
        </p>
      ) : null}
    </div>
  );
}
