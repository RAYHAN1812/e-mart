import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { ProductEditor } from "@/components/admin/product-editor";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrandOptions, getCategoryOptions } from "@/lib/admin/catalog";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";

export const metadata: Metadata = { title: "New product" };

export default function NewProductPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <div>
        <Link href="/admin/products" className="text-sm text-primary hover:underline">
          Products
        </Link>
        <h1 className="mt-0.5 text-xl font-semibold">New product</h1>
      </div>
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <Editor />
      </Suspense>
    </div>
  );
}

async function Editor() {
  const ctx = await requirePermission("products.write");
  const [categories, brands] = await Promise.all([getCategoryOptions(), getBrandOptions()]);
  return (
    <ProductEditor product={null} categories={categories} brands={brands} canSetStock={can(ctx, "inventory.write")} />
  );
}
