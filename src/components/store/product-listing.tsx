import { siteTextValue } from "@/components/site-text";
import { getTrackingIds, trackId } from "@/lib/catalog/tracking-ids";
import { Fragment, Suspense } from "react";
import { getBrands, listProducts } from "@/lib/catalog/queries";
import { parseFilters } from "@/lib/catalog/filters";
import type { ProductFilters } from "@/lib/catalog/types";
import { DataLayerEvent } from "@/components/tracking/data-layer-event";
import { Skeleton } from "@/components/ui/skeleton";
import { takaOf } from "@/lib/tracking/data-layer";
import { AddressFilters, FilterSidebar, MobileFilters, SortSelect } from "./listing-controls";
import { Pagination } from "./pagination";
import { shopLook } from "@/lib/ui-settings/grid-style";
import { getUiSettings } from "@/lib/ui-settings/get";
import { ProductGrid } from "./product-grid";

type SP = Record<string, string | string[] | undefined>;
const PER_PAGE = 18;

async function Results({
  base,
  searchParams,
  basePath,
  defaultSort,
  customLook,
}: {
  base: ProductFilters;
  searchParams?: Promise<SP>;
  basePath: string;
  defaultSort?: ProductFilters["sort"];
  customLook?: boolean;
}) {
  const params = searchParams ? await searchParams : {};
  const parsed = parseFilters(params);
  const filters = { ...parsed, ...base, sort: parsed.sort ?? defaultSort, perPage: PER_PAGE };
  if (base.q === undefined && filters.q === undefined) delete filters.q;
  const [{ items, total }, ids, ui] = await Promise.all([listProducts(filters), getTrackingIds(), getUiSettings()]);
  const page = filters.page ?? 1;
  const emptyText = (await siteTextValue("listing.empty")) ?? "";
  return (
    <>
      <p className="mb-5 text-sm text-muted-foreground" aria-live="polite">
        {total === 0 ? emptyText : `${total} ${total === 1 ? "product" : "products"}`}
      </p>
      <h2 className="sr-only">Product list</h2>
      {items.length ? (
        <DataLayerEvent
          event="view_item_list"
          list={{ id: basePath.slice(1).replaceAll("/", "_"), name: basePath }}
          items={items.map((p) => ({
            item_id: trackId(ids, p.id),
            item_name: p.name,
            item_brand: p.brand_name ?? undefined,
            item_category: p.category_name,
            price: takaOf(p.price),
            quantity: 1,
          }))}
        />
      ) : null}
      {items.length ? (
        <ProductGrid
          products={items}
          className="xl:grid-cols-4 2xl:grid-cols-5"
          look={customLook ? ui.grid : shopLook(ui.grid)}
          first={4}
        />
      ) : (
        <EmptyState />
      )}
      <Pagination page={page} total={total} perPage={PER_PAGE} basePath={basePath} params={params} />
    </>
  );
}

function EmptyState() {
  return (
    <div className="rounded-xl bg-surface px-6 py-16 text-center">
      <p className="font-display text-2xl">Nothing here yet</p>
      <p className="mt-2 text-muted-foreground">Try removing a filter or searching for something else.</p>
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
  customLook,
}: {
  base: ProductFilters;
  /** Left out on the pages that are saved whole: reading the address would need the server at every visit. */
  searchParams?: Promise<SP>;
  basePath: string;
  defaultSort?: ProductFilters["sort"];
  /** All Products always has the owner-saved Product Card & Grid look; other lists only when it is for the whole shop. */
  customLook?: boolean;
}) {
  const brands = await getBrands();
  const Filters = searchParams ? AddressFilters : Fragment;
  return (
    <div className="grid gap-8 lg:grid-cols-[220px_1fr]">
      {/* The filters read the address, so they arrive a moment later: their column and row are kept free until then. */}
      <Suspense fallback={<div className="hidden lg:block" />}>
        <Filters>
          <FilterSidebar brands={brands} />
        </Filters>
      </Suspense>
      <div>
        <div className="mb-4 flex min-h-9 items-center justify-between gap-3">
          <Suspense fallback={null}>
            <Filters>
              <MobileFilters brands={brands} />
              <div className="ml-auto">
                <SortSelect />
              </div>
            </Filters>
          </Suspense>
        </div>
        <Suspense fallback={<GridSkeleton />}>
          <Results
            base={base}
            searchParams={searchParams}
            basePath={basePath}
            defaultSort={defaultSort}
            customLook={customLook}
          />
        </Suspense>
      </div>
    </div>
  );
}
