import { bnNum } from "@/lib/bn";
import { Suspense } from "react";
import { getBrands, listProducts } from "@/lib/catalog/queries";
import { parseFilters } from "@/lib/catalog/filters";
import type { ProductFilters } from "@/lib/catalog/types";
import { Skeleton } from "@/components/ui/skeleton";
import { FilterSidebar, MobileFilters, SortSelect } from "./listing-controls";
import { Pagination } from "./pagination";
import { ProductGrid } from "./product-grid";

type SP = Record<string, string | string[] | undefined>;
const PER_PAGE = 24;

async function Results({
  base,
  searchParams,
  basePath,
  defaultSort,
}: {
  base: ProductFilters;
  searchParams: Promise<SP>;
  basePath: string;
  defaultSort?: ProductFilters["sort"];
}) {
  const params = await searchParams;
  const parsed = parseFilters(params);
  const filters = { ...parsed, ...base, sort: parsed.sort ?? defaultSort, perPage: PER_PAGE };
  if (base.q === undefined && filters.q === undefined) delete filters.q;
  const { items, total } = await listProducts(filters);
  const page = filters.page ?? 1;
  return (
    <>
      <p className="mb-5 text-sm text-muted-foreground" aria-live="polite">
        {total === 0 ? "এই ফিল্টারে কোনো পণ্য নেই।" : `${bnNum(total)}টি পণ্য`}
      </p>
      <h2 className="sr-only">পণ্যের তালিকা</h2>
      {items.length ? <ProductGrid products={items} className="xl:grid-cols-4 2xl:grid-cols-5" /> : <EmptyState />}
      <Pagination page={page} total={total} perPage={PER_PAGE} basePath={basePath} params={params} />
    </>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl bg-surface px-6 py-16 text-center">
      <p className="font-display text-2xl">এখানে এখনো কিছু নেই</p>
      <p className="mt-2 text-muted-foreground">একটি ফিল্টার সরিয়ে দেখুন, অথবা অন্য কিছু খুঁজুন।</p>
    </div>
  );
}

function GridSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="space-y-3">
          <Skeleton className="aspect-[4/5] rounded-lg" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export async function ProductListing({
  base,
  searchParams,
  basePath,
  defaultSort,
}: {
  base: ProductFilters;
  searchParams: Promise<SP>;
  basePath: string;
  defaultSort?: ProductFilters["sort"];
}) {
  const brands = await getBrands();
  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      <Suspense fallback={null}>
        <FilterSidebar brands={brands} />
      </Suspense>
      <div>
        <div className="mb-4 flex items-center justify-between gap-3">
          <Suspense fallback={null}>
            <MobileFilters brands={brands} />
            <div className="ml-auto">
              <SortSelect />
            </div>
          </Suspense>
        </div>
        <Suspense fallback={<GridSkeleton />}>
          <Results base={base} searchParams={searchParams} basePath={basePath} defaultSort={defaultSort} />
        </Suspense>
      </div>
    </div>
  );
}
