import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Price } from "./price";
import { Rating } from "./rating";
import type { Paisa } from "@/lib/money";
import type { ProductCardRow } from "@/lib/catalog/types";
import { mediaUrl } from "@/lib/media";
import { WishlistButton } from "./wishlist-button";
import { QuickAdd } from "./quick-add";
import { discountPercent } from "@/lib/money";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

export type ProductCardData = {
  id: string;
  slug: string;
  name: string;
  brand?: string | null;
  imageUrl: string;
  imageAlt: string;
  price: Paisa;
  compareAt?: Paisa | null;
  rating?: { value: number; count: number } | null;
  stock: number;
  badge?: "new" | "flash" | null;
  variantId?: string;
  variantCount?: number;
  /** Share of flash-sale stock already sold, 0 to 1. Shown as a bar on sale cards. */
  soldShare?: number | null;
};

export function toCardData(row: ProductCardRow): ProductCardData {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    brand: row.brand_name,
    imageUrl: mediaUrl(row.image_path) ?? "/samples/tote.jpg",
    imageAlt: row.image_alt || row.name,
    price: row.price,
    compareAt: row.compare_at_price,
    rating: row.rating_count > 0 ? { value: Number(row.rating_avg), count: row.rating_count } : null,
    stock: row.available,
    badge: row.flash_ends_at ? "flash" : row.is_new ? "new" : null,
    variantId: row.variant_id,
    variantCount: row.variant_count,
    soldShare:
      row.flash_ends_at && row.sold_count + row.available > 0
        ? row.sold_count / (row.sold_count + row.available)
        : null,
  };
}

export function ProductCard({ product }: { product: ProductCardData }) {
  const soldOut = product.stock <= 0;
  const lowStock = !soldOut && product.stock <= 5;
  const off = product.compareAt ? discountPercent(product.compareAt, product.price) : 0;
  return (
    <article
      className="group relative flex h-full flex-col rounded-lg border bg-card p-2.5 transition-shadow duration-200 hover:shadow-[0_6px_24px_-10px_rgb(0_0_0/0.28)] sm:p-3"
      data-price={product.price}
    >
      <div className="relative z-[1] aspect-square overflow-hidden rounded-md bg-white">
        <Image
          src={product.imageUrl}
          alt={product.imageAlt}
          fill
          sizes="(min-width: 1280px) 16vw, (min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
          className={cn(
            "object-contain p-1 transition-transform duration-300 group-hover:scale-[1.04]",
            soldOut && "opacity-60 grayscale",
          )}
        />
        {/* The picture opens the product too; the title link below is the one in the tab order. */}
        <Link href={`/products/${product.slug}`} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />
        <div className="absolute top-1.5 left-1.5 flex flex-col items-start gap-1">
          {off >= 5 ? (
            <span className="tabular rounded-sm bg-sale px-1.5 py-0.5 text-[11px] font-bold text-white">
              −{bnNum(off)}%
            </span>
          ) : null}
          {product.badge === "flash" ? (
            <Badge tone="accent">ফ্ল্যাশ সেল</Badge>
          ) : product.badge === "new" ? (
            <Badge tone="progress">নতুন</Badge>
          ) : null}
        </div>
        <WishlistButton productId={product.id} name={product.name} className="absolute top-1 right-1" />
        {soldOut ? (
          <span className="absolute inset-x-2 bottom-2 rounded-md bg-background/90 py-1.5 text-center text-xs font-medium">
            স্টক শেষ
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 pt-2.5">
        <h3 className="line-clamp-2 min-h-[2.5em] text-sm leading-snug">
          <Link
            href={`/products/${product.slug}`}
            className="after:absolute after:inset-0 hover:text-primary hover:underline focus-visible:outline-none"
          >
            {product.name}
          </Link>
        </h3>
        {product.rating ? <Rating value={product.rating.value} count={product.rating.count} /> : null}
        <Price price={product.price} compareAt={product.compareAt} size="lg" className="[&>span:first-child]:text-lg" />
        {product.soldShare != null && product.soldShare >= 0.1 && !soldOut ? (
          <div>
            <div className="h-1.5 overflow-hidden rounded-full bg-sale/15">
              <div
                className="h-full rounded-full bg-sale"
                style={{ width: `${Math.max(8, Math.round(product.soldShare * 100))}%` }}
              />
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {lowStock
                ? `মাত্র ${bnNum(product.stock)}টি বাকি`
                : `${bnNum(Math.round(product.soldShare * 100))}% বিক্রি হয়েছে`}
            </p>
          </div>
        ) : lowStock ? (
          <p className="text-xs font-medium text-sale">মাত্র {bnNum(product.stock)}টি বাকি</p>
        ) : null}
        {!soldOut ? <p className="text-[11px] text-muted-foreground">ক্যাশ অন ডেলিভারি</p> : null}
        <div className="mt-auto pt-2">
          {soldOut ? null : (
            <QuickAdd
              productId={product.id}
              variantId={product.variantId}
              slug={product.slug}
              name={product.name}
              image={product.imageUrl}
              hasOptions={(product.variantCount ?? 1) > 1}
              soldOut={soldOut}
            />
          )}
        </div>
      </div>
    </article>
  );
}
