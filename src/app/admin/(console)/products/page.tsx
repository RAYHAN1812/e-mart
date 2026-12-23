import { DeleteProductButton } from "./delete-product-button";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { bnNum, countOf } from "@/lib/bn";
import { Suspense } from "react";
import { Plus } from "lucide-react";
import { ClearLink } from "@/components/admin/clear-link";
import { Pagination } from "@/components/store/pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  getCategoryOptions,
  listAdminProducts,
  parseProductFilters,
  PRODUCTS_PER_PAGE,
  productStatusLabel,
  productStatuses,
} from "@/lib/admin/catalog";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";

export const metadata: Metadata = { title: "Products" };

export default function ProductsPage({ searchParams }: PageProps<"/admin/products">) {
  return (
    <div className="mx-auto max-w-7xl space-y-4">
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <Products searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const tone = { draft: "neutral", active: "success", archived: "warning" } as const;

async function Products({ searchParams }: Pick<PageProps<"/admin/products">, "searchParams">) {
  const ctx = await requirePermission("products.read");
  const canDelete = can(ctx, "products.write");
  const sp = await searchParams;
  const f = parseProductFilters(sp);
  const [{ rows, total }, categories] = await Promise.all([listAdminProducts(f), getCategoryOptions()]);
  return (
    <>
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Products</h1>
        {can(ctx, "products.write") ? (
          <Button asChild size="sm">
            <Link href="/admin/products/new">
              <Plus /> New product
            </Link>
          </Button>
        ) : null}
      </div>
      <form
        key={JSON.stringify(f)}
        className="flex flex-wrap items-end gap-2 rounded-lg border bg-card p-3 text-sm"
        role="search"
      >
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Search</span>
          <input
            name="q"
            defaultValue={f.q}
            placeholder="Product name"
            className="h-9 w-56 rounded-md border border-input bg-background px-3"
          />
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Status</span>
          <select
            name="status"
            defaultValue={f.status ?? ""}
            className="h-9 rounded-md border border-input bg-background px-2"
          >
            <option value="">Any</option>
            {productStatuses.map((s) => (
              <option key={s} value={s}>
                {productStatusLabel[s]}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Category</span>
          <select
            name="category"
            defaultValue={f.category ?? ""}
            className="h-9 rounded-md border border-input bg-background px-2"
          >
            <option value="">Any</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {"  ".repeat(c.depth ?? 0)}
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-1">
          <span className="text-xs text-muted-foreground">Stock</span>
          <select
            name="stock"
            defaultValue={f.stock ?? ""}
            className="h-9 rounded-md border border-input bg-background px-2"
          >
            <option value="">Any</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </select>
        </label>
        <button type="submit" className="h-9 rounded-md bg-primary px-4 text-primary-foreground">
          Apply
        </button>
        <ClearLink href="/admin/products" show={!!(f.q || f.status || f.category || f.stock)} />
      </form>
      <ul className="divide-y rounded-lg border bg-card text-sm md:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link href={`/admin/products/${r.id}`} className="flex items-center gap-3 p-3 active:bg-secondary/60">
              <span className="relative size-12 shrink-0 overflow-hidden rounded bg-secondary">
                {r.image_path ? (
                  <Image src={mediaUrl(r.image_path)!} alt="" fill sizes="48px" className="object-cover" />
                ) : null}
              </span>
              <span className="min-w-0 flex-1 space-y-1">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                  <Badge tone={tone[r.status]}>{productStatusLabel[r.status]}</Badge>
                  <span className="tabular text-foreground">{r.min_price == null ? "–" : formatBDT(r.min_price)}</span>
                  <span className={r.available <= 0 ? "text-destructive" : r.low_stock ? "text-warning" : ""}>
                    Inventory {bnNum(r.available)}
                  </span>
                </span>
              </span>
            </Link>
            {canDelete ? (
              <div className="border-t px-3 py-2">
                <DeleteProductButton id={r.id} name={r.name} />
              </div>
            ) : null}
          </li>
        ))}
        {rows.length === 0 ? (
          <li className="p-8 text-center text-muted-foreground">No products match these filters.</li>
        ) : null}
      </ul>
      <div
        role="region"
        aria-label="Products"
        tabIndex={0}
        className="hidden overflow-x-auto rounded-lg border bg-card md:block"
      >
        <table className="w-full min-w-[760px] text-sm">
          <thead className="border-b text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-4 py-2.5 font-normal">Product</th>
              <th className="px-4 py-2.5 font-normal">Status</th>
              <th className="px-4 py-2.5 font-normal">Category</th>
              <th className="px-4 py-2.5 text-right font-normal">Price</th>
              <th className="px-4 py-2.5 text-right font-normal">Available</th>
              {canDelete ? <th className="px-4 py-2.5 font-normal">Delete</th> : null}
            </tr>
          </thead>
          <tbody className="divide-y">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-secondary/60">
                <td className="px-4 py-2">
                  <Link href={`/admin/products/${r.id}`} className="flex items-center gap-3">
                    <span className="relative size-10 shrink-0 overflow-hidden rounded bg-secondary">
                      {r.image_path ? (
                        <Image src={mediaUrl(r.image_path)!} alt="" fill sizes="40px" className="object-cover" />
                      ) : null}
                    </span>
                    <span>
                      <span className="font-medium hover:underline">{r.name}</span>
                      <span className="block text-xs text-muted-foreground">
                        {r.brand_name ?? "No brand"}, {countOf(r.variant_count, "variant")}
                      </span>
                    </span>
                  </Link>
                </td>
                <td className="px-4 py-2">
                  <Badge tone={tone[r.status]}>{productStatusLabel[r.status]}</Badge>
                </td>
                <td className="px-4 py-2 text-muted-foreground">{r.category_name}</td>
                <td className="tabular px-4 py-2 text-right">
                  {r.min_price == null
                    ? "–"
                    : r.min_price === r.max_price
                      ? formatBDT(r.min_price)
                      : `${formatBDT(r.min_price)} to ${formatBDT(r.max_price!)}`}
                </td>
                <td
                  className={`tabular px-4 py-2 text-right ${r.available <= 0 ? "text-destructive" : r.low_stock ? "text-warning" : ""}`}
                >
                  {r.available}
                </td>
                {canDelete ? (
                  <td className="px-4 py-2 align-top">
                    <DeleteProductButton id={r.id} name={r.name} />
                  </td>
                ) : null}
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? (
          <p className="p-8 text-center text-sm text-muted-foreground">No products match these filters.</p>
        ) : null}
      </div>
      <div className="flex items-center justify-between text-sm text-muted-foreground">
        <span>Total {countOf(total, "product")}</span>
        <Pagination page={f.page} total={total} perPage={PRODUCTS_PER_PAGE} basePath="/admin/products" params={sp} />
      </div>
    </>
  );
}
