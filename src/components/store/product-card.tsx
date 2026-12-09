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
    <article className="group relative flex flex-col" data-price={product.price}>
      <div className="relative z-[1] aspect-[4/5] overflow-hidden rounded-2xl bg-surface ring-1 ring-black/[0.03] transition-[box-shadow,transform] duration-500 ease-out group-hover:-translate-y-1 group-hover:shadow-[0_22px_40px_-18px_rgb(0_60_38/0.45)] motion-reduce:group-hover:translate-y-0">
        <Image
          src={product.imageUrl}
          alt={product.imageAlt}
          fill
          sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
          className={cn(
            "object-cover transition-transform duration-700 ease-out group-hover:scale-[1.07]",
            soldOut && "opacity-60 grayscale",
          )}
        />
        {/* The picture opens the product too; the title link below is the one in the tab order. */}
        <Link href={`/products/${product.slug}`} tabIndex={-1} aria-hidden="true" className="absolute inset-0" />
        <div className="absolute top-2.5 left-2.5 flex flex-col items-start gap-1.5">
          {product.badge === "flash" ? (
            <Badge tone="sale">ফ্ল্যাশ সেল</Badge>
          ) : product.badge === "new" ? (
            <Badge tone="accent">নতুন</Badge>
          ) : null}
          {off >= 5 ? (
            <span className="tabular rounded-full bg-foreground px-2 py-0.5 text-[11px] font-semibold text-background">
              −{bnNum(off)}%
            </span>
          ) : null}
        </div>
        <WishlistButton productId={product.id} name={product.name} className="absolute top-2 right-2" />
        {soldOut ? (
          <span className="absolute inset-x-3 bottom-3 rounded-full bg-background/90 py-2 text-center text-xs font-medium">
            স্টক শেষ
          </span>
        ) : (
          <div className="absolute inset-x-3 bottom-3 hidden translate-y-3 opacity-0 transition-all duration-300 ease-out group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100 sm:block">
            <QuickAdd
              productId={product.id}
              variantId={product.variantId}
              slug={product.slug}
              name={product.name}
              image={product.imageUrl}
              hasOptions={(product.variantCount ?? 1) > 1}
              soldOut={soldOut}
            />
          </div>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 pt-3">
        {product.brand ? <p className="text-xs tracking-wide text-muted-foreground">{product.brand}</p> : null}
        <h3 className="line-clamp-2 text-sm leading-snug font-medium">
          <Link
            href={`/products/${product.slug}`}
            className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat transition-[background-size] duration-500 group-hover:bg-[length:100%_1px] after:absolute after:inset-0 focus-visible:outline-none"
          >
            {product.name}
          </Link>
        </h3>
        {product.rating ? <Rating value={product.rating.value} count={product.rating.count} /> : null}
        <Price price={product.price} compareAt={product.compareAt} className="mt-auto pt-1" />
        {product.soldShare != null && product.soldShare >= 0.1 && !soldOut ? (
          <div className="mt-1.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-sale/15">
              <div
                className="h-full rounded-full bg-gradient-to-r from-accent to-sale"
                style={{ width: `${Math.max(8, Math.round(product.soldShare * 100))}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {lowStock ? `মাত্র ${bnNum(product.stock)}টি বাকি` : `${bnNum(Math.round(product.soldShare * 100))}% বিক্রি হয়েছে`}
            </p>
          </div>
        ) : lowStock ? (
          <p className="text-xs font-medium text-warning">মাত্র {bnNum(product.stock)}টি বাকি</p>
        ) : null}
      </div>
    </article>
  );
}
