import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionForm, field, submitBtn } from "@/components/admin/action-form";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnNum } from "@/lib/bn";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { saveBrand } from "./actions";

export const metadata: Metadata = { title: "ব্র্যান্ড" };

export default function BrandsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold">ব্র্যান্ড</h1>
      <Suspense fallback={<Skeleton className="h-[50vh]" />}>
        <Brands />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  name: string;
  slug: string;
  logo_path: string | null;
  is_active: boolean;
  products: { count: number }[];
};

function BrandFields({ b }: { b?: Row }) {
  return (
    <div className="grid items-end gap-2 sm:grid-cols-[1fr_1fr_1fr_auto_auto]">
      {b ? <input type="hidden" name="id" value={b.id} /> : null}
      <label className="grid gap-1 text-xs text-muted-foreground">
        নাম
        <input name="name" defaultValue={b?.name} required className={field} />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        লিংক
        <input name="slug" defaultValue={b?.slug} required placeholder="brand-name" className={field} />
      </label>
      <label className="grid gap-1 text-xs text-muted-foreground">
        লোগো (ঐচ্ছিক)
        <input name="logo_path" defaultValue={b?.logo_path ?? ""} className={field} />
      </label>
      <label className="flex h-9 items-center gap-2 text-sm">
        <input type="checkbox" name="is_active" defaultChecked={b ? b.is_active : true} /> চালু
      </label>
      <button type="submit" className={submitBtn}>
        {b ? "সংরক্ষণ" : "যোগ করুন"}
      </button>
    </div>
  );
}

async function Brands() {
  const ctx = await requirePermission("products.read");
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("brands")
    .select("id, name, slug, logo_path, is_active, products(count)")
    .order("name")
    .returns<Row[]>();
  const rows = data ?? [];
  const canWrite = can(ctx, "products.write");
  return (
    <>
      {canWrite ? (
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 font-medium">নতুন ব্র্যান্ড</h2>
          <ActionForm action={saveBrand} resetOnSuccess>
            <BrandFields />
          </ActionForm>
        </section>
      ) : null}
      <ul className="divide-y rounded-lg border bg-card">
        {rows.map((b) => (
          <li key={b.id} className="space-y-2 p-4">
            <div className="flex items-center gap-2 text-sm">
              <span className="font-medium">{b.name}</span>
              {b.is_active ? <Badge tone="success">চালু</Badge> : <Badge>বন্ধ</Badge>}
              <span className="text-muted-foreground">{bnNum(b.products[0]?.count ?? 0)}টি পণ্য</span>
            </div>
            {canWrite ? (
              <ActionForm action={saveBrand}>
                <BrandFields b={b} />
              </ActionForm>
            ) : null}
          </li>
        ))}
        {rows.length === 0 ? <li className="p-8 text-center text-sm text-muted-foreground">কোনো ব্র্যান্ড নেই।</li> : null}
      </ul>
    </>
  );
}
