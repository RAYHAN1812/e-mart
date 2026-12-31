import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Price } from "./price";
import { Rating } from "./rating";
import type { Paisa } from "@/lib/money";
import type { ProductCardRow } from "@/lib/catalog/types";
import { mediaUrl } from "@/lib/media";
import { QuickAdd } from "./quick-add";
import { discountPercent } from "@/lib/money";
import { cn } from "@/lib/utils";
import { bnNum, langOf } from "@/lib/bn";
import type { GridLook } from "@/lib/ui-settings/defaults";
import { cardLook } from "@/lib/ui-settings/grid-style";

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
  badge?: "flash" | null;
  variantId?: string;
  variantCount?: number;
  /** For the events of the order button: the short id ads know the product by, and its category. */
  trackingId?: string;
  category?: string;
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
    // No "New" mark on pictures (owner's request, Dec 2026); the product's own date is unchanged.
    badge: row.flash_ends_at ? "flash" : null,
    variantId: row.variant_id,
    variantCount: row.variant_count,
    trackingId: row.tracking_id,
    category: row.category_name,
    soldShare:
      row.flash_ends_at && row.sold_count + row.available > 0
        ? row.sold_count / (row.sold_count + row.available)
        : null,
  };
}

export function ProductCard({
  product,
  look,
  first,
  lead = first,
}: {
  product: ProductCardData;
  look?: GridLook | null;
  /** In the first rows of a listing: its picture is among the first things a shopper sees, so it isn't put off. */
  first?: boolean;
  /** Its picture is fetched before the others: likely the largest thing on screen. Left out: the same as `first`. */
  lead?: boolean;
}) {
  const soldOut = product.stock <= 0;
  const lowStock = !soldOut && product.stock <= 5;
  const off = product.compareAt ? discountPercent(product.compareAt, product.price) : 0;
  const css = look ? cardLook(look, off > 0) : null;
  return (
    <article
      className={cn(
        "group relative flex h-full flex-col bg-card",
        css
          ? "pcard border-border"
          : "rounded-lg border p-2.5 transition-shadow duration-200 hover:shadow-[0_6px_24px_-10px_rgb(0_0_0/0.28)] sm:p-3",
      )}
      style={css?.card}
      data-price={product.price}
    >
      {/* The title's link covers the whole card, so the picture opens the product too. */}
      <div data-card-image="" className="relative aspect-square overflow-hidden rounded-md bg-white" style={css?.image}>
        <Image
          src={product.imageUrl}
          alt={product.imageAlt}
          fill
          sizes="(min-width: 1280px) 16vw, (min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
          loading={first ? "eager" : "lazy"}
          fetchPriority={lead ? "high" : "auto"}
          className={cn(
            "object-contain p-1 transition-transform duration-300 group-hover:scale-[1.04]",
            soldOut && "opacity-60 grayscale",
          )}
          style={css?.picture}
        />
        <div className="absolute top-1.5 left-1.5 flex flex-col items-start gap-1">
          {off >= 5 && css?.showDiscount !== false ? (
            <span
              data-card-discount=""
              className="tabular rounded-sm bg-sale px-1.5 py-0.5 text-[11px] font-bold text-white"
              style={css?.discount}
            >
              −{bnNum(off)}%
            </span>
          ) : null}
          {product.badge === "flash" ? <Badge tone="accent">Flash sale</Badge> : null}
        </div>
        {soldOut ? (
          <span className="absolute inset-x-2 bottom-2 rounded-md bg-background/90 py-1.5 text-center text-xs font-medium">
            Out of stock
          </span>
        ) : null}
      </div>
      <div className="flex flex-1 flex-col gap-1 pt-2.5">
        <div className={css ? "pc-head" : "contents"}>
          <h3
            className={cn("t-title sm:line-clamp-2 sm:min-h-[2.5em]", css ? "pc-name" : "text-sm leading-snug")}
            style={css?.title}
          >
            <Link
              href={`/product/${product.slug}`}
              lang={langOf(product.name)}
              className="after:absolute after:inset-0 after:rounded-lg hover:text-primary hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-ring"
            >
              {product.name}
            </Link>
          </h3>
          {css ? null : product.rating ? <Rating value={product.rating.value} count={product.rating.count} /> : null}
          <Price
            price={product.price}
            compareAt={product.compareAt}
            size="lg"
            className={cn("[&>span:first-child]:text-lg", css && "pc-price")}
            priceCss={css?.price}
            compareCss={css?.original}
            offCss={css?.discount}
            showOff={css?.showDiscount}
          />
        </div>
        {css && product.rating ? <Rating value={product.rating.value} count={product.rating.count} /> : null}
        {product.soldShare != null && product.soldShare >= 0.1 && !soldOut ? (
          <div>
            <div className="h-1.5 overflow-hidden rounded-full bg-sale/15">
              <div
                className="h-full rounded-full bg-sale"
                style={{ width: `${Math.max(8, Math.round(product.soldShare * 100))}%` }}
              />
            </div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {lowStock ? `Only ${product.stock} left` : `${Math.round(product.soldShare * 100)}% claimed`}
            </p>
          </div>
        ) : lowStock ? (
          <p className="text-xs font-medium text-sale">Only {bnNum(product.stock)} left</p>
        ) : null}
        <div className="mt-auto pt-2">
          <QuickAdd
            productId={product.id}
            variantId={product.variantId}
            slug={product.slug}
            name={product.name}
            price={product.price}
            trackingId={product.trackingId}
            category={product.category}
            brand={product.brand}
            hasOptions={(product.variantCount ?? 1) > 1}
            soldOut={soldOut}
            style={css?.button}
            text={look?.button.label}
          />
        </div>
      </div>
    </article>
  );
}
