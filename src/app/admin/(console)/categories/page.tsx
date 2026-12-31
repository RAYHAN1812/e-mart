import { getBrand } from "@/lib/brand/get-brand";
import { isHiddenCategory } from "@/lib/brand/hidden-categories";
import type { Metadata } from "next";
import { Suspense } from "react";
import { ActionButton } from "@/components/admin/action-button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { countOf } from "@/lib/bn";
import { mediaUrl } from "@/lib/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { BrandList } from "../brands/brand-list";
import { deleteCategory } from "./actions";
import { CategoryForm, EditToggle, type CategoryRow } from "./forms";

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
  const brand = await getBrand();
  const db = await createSupabaseServerClient();
  const { data: cats } = await db
    .from("categories")
    .select(
      "id, name, slug, parent_id, position, is_active, show_in_nav, description, seo_title, seo_description, image_path, products(count)",
    )
    .order("position")
    .order("name")
    .throwOnError();
  const flat: CategoryRow[] = [];
  const walk = (parent: string | null, depth: number) =>
    cats
      .filter((c) => c.parent_id === parent)
      .forEach(({ products, ...c }) => {
        flat.push({ ...c, depth, product_count: products[0]?.count ?? 0 });
        walk(c.id, depth + 1);
      });
  walk(null, 0);

  return (
    <>
      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-1 text-sm font-medium">Categories</h2>
        <p className="px-4 pb-2 text-xs text-muted-foreground">
          A category can be deleted once no products and no subcategories are in it.
        </p>
        <ul className="divide-y border-t">
          {flat
            .filter((c) => !isHiddenCategory(brand, c.slug))
            .map((c) => (
              <li key={c.id} className="px-4 py-2.5" style={{ paddingLeft: `${1 + c.depth * 1.5}rem` }}>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  {c.image_path ? (
                    // eslint-disable-next-line @next/next/no-img-element -- a small preview of the stored file
                    <img
                      src={mediaUrl(c.image_path, "site-media")!}
                      alt=""
                      className="size-9 rounded border bg-white object-contain"
                    />
                  ) : null}
                  <span className="font-medium">{c.name}</span>
                  <span className="text-muted-foreground">/{c.slug}</span>
                  {!c.is_active ? <Badge tone="neutral">Hidden</Badge> : null}
                  <span className="ml-auto text-muted-foreground">{countOf(c.product_count, "product")}</span>
                  {write && !c.product_count && !flat.some((x) => x.parent_id === c.id) ? (
                    <ActionButton
                      action={deleteCategory}
                      fields={{ id: c.id }}
                      question={`Delete “${c.name}”?`}
                      yes="Delete"
                      aria-label={`Delete ${c.name}`}
                      className="text-destructive"
                    >
                      Delete
                    </ActionButton>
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
        <BrandList write={write} />
      </section>
    </>
  );
}
