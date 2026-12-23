import { DeleteProductButton } from "../delete-product-button";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductEditor } from "@/components/admin/product-editor";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrandOptions, getCategoryOptions, getProductForEdit } from "@/lib/admin/catalog";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Edit product" };

export default function EditProductPage({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href="/admin/products" className="text-sm text-primary hover:underline">
        Products
      </Link>
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <Editor params={params} searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Editor({ params, searchParams }: PageProps<"/admin/products/[id]">) {
  const ctx = await requirePermission("products.read");
  const [{ id }, { created }] = await Promise.all([params, searchParams]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [product, categories, brands] = await Promise.all([
    getProductForEdit(id),
    getCategoryOptions(),
    getBrandOptions(),
  ]);
  if (!product) notFound();
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{product.name}</h1>
        {can(ctx, "marketing.write") ? (
          <Link
            href={`/admin/landing-pages/new?product=${product.id}`}
            className="rounded-md border px-3 py-1.5 text-sm hover:bg-secondary"
          >
            Create landing page
          </Link>
        ) : null}
        {can(ctx, "products.write") ? (
          <DeleteProductButton id={id} name={product.name} redirectTo="/admin/products" />
        ) : null}
      </div>
      {can(ctx, "products.write") ? (
        <ProductEditor
          product={product}
          created={created !== undefined}
          categories={categories}
          brands={brands}
          canSetStock={can(ctx, "inventory.write")}
        />
      ) : (
        <p className="text-sm text-muted-foreground">You can view products but not edit them.</p>
      )}
    </>
  );
}
