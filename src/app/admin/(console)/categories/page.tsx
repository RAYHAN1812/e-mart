import { isHiddenCategory } from "@/config/hidden-categories";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteCategory } from "./actions";
import { BrandForm, CategoryForm, EditToggle, type BrandRow, type CategoryRow } from "./forms";

export const metadata: Metadata = { title: "Categories and brands" };

export default function CategoriesPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-xl font-semibold">Categories and brands</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  const ctx = await requirePermission("products.read");
  const write = can(ctx, "products.write");
  const db = await createSupabaseServerClient();
  const [{ data: cats }, { data: brandRows }, { data: products }] = await Promise.all([
    db
      .from("categories")
      .select("id, name, slug, parent_id, position, is_active, show_in_nav, description, seo_title, seo_description")
      .order("position")
      .order("name"),
    db.from("brands").select("id, name, slug, is_active").order("name"),
    db.from("products").select("category_id, brand_id"),
  ]);
  const count = (key: "category_id" | "brand_id", id: string) => (products ?? []).filter((p) => p[key] === id).length;
  const flat: CategoryRow[] = [];
  const walk = (parent: string | null, depth: number) =>
    (cats ?? [])
      .filter((c) => c.parent_id === parent)
      .forEach((c) => {
        flat.push({ ...c, depth, product_count: count("category_id", c.id) });
        walk(c.id, depth + 1);
      });
  walk(null, 0);
  const brands: BrandRow[] = (brandRows ?? []).map((b) => ({ ...b, product_count: count("brand_id", b.id) }));

  return (
    <>
      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">Categories</h2>
        <ul className="divide-y border-t">
          {flat
            .filter((c) => !isHiddenCategory(c.slug))
            .map((c) => (
              <li key={c.id} className="px-4 py-2.5" style={{ paddingLeft: `${1 + c.depth * 1.5}rem` }}>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-medium">{c.name}</span>
                  <span className="text-muted-foreground">/{c.slug}</span>
                  {!c.is_active ? <Badge tone="neutral">Hidden</Badge> : null}
                  <span className="ml-auto text-muted-foreground">
                    {c.product_count} {c.product_count === 1 ? "product" : "products"}
                  </span>
                  {write ? (
                    <form action={deleteCategory}>
                      <input type="hidden" name="id" value={c.id} />
                      <button
                        type="submit"
                        disabled={c.product_count > 0 || flat.some((x) => x.parent_id === c.id)}
                        className="text-destructive hover:underline disabled:cursor-not-allowed disabled:opacity-40"
                        title={c.product_count ? "Move its products first" : undefined}
                      >
                        Delete
                      </button>
                    </form>
                  ) : null}
                </div>
                {write ? (
                  <EditToggle label="Edit">
                    <CategoryForm category={c} categories={flat} />
                  </EditToggle>
                ) : null}
              </li>
            ))}
        </ul>
        {write ? (
          <div className="border-t p-4">
            <h3 className="mb-3 text-sm font-medium">Add a category</h3>
            <CategoryForm categories={flat} />
          </div>
        ) : null}
      </section>

      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">Brands</h2>
        <ul className="divide-y border-t">
          {brands.map((b) => (
            <li key={b.id} className="px-4 py-2.5 text-sm">
              <div className="flex items-center gap-3">
                <span className="font-medium">{b.name}</span>
                {!b.is_active ? <Badge tone="neutral">Hidden</Badge> : null}
                <span className="ml-auto text-muted-foreground">
                  {b.product_count} {b.product_count === 1 ? "product" : "products"}
                </span>
              </div>
              {write ? (
                <EditToggle label="Edit">
                  <BrandForm brand={b} />
                </EditToggle>
              ) : null}
            </li>
          ))}
        </ul>
        {write ? (
          <div className="border-t p-4">
            <BrandForm />
          </div>
        ) : null}
      </section>
    </>
  );
}
