import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { BrandList } from "./brand-list";

export const metadata: Metadata = { title: "Brands" };

export default function BrandsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <h1 className="text-xl font-semibold">Brands</h1>
      <Suspense fallback={<Skeleton className="h-[50vh]" />}>
        <Brands />
      </Suspense>
    </div>
  );
}

async function Brands() {
  const ctx = await requirePermission("products.read");
  return (
    <section className="rounded-lg border bg-card">
      <BrandList write={can(ctx, "products.write")} />
    </section>
  );
}
