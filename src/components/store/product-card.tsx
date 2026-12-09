import Image from "next/image";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Price } from "./price";
import { Rating } from "./rating";
import type { Paisa } from "@/lib/money";
import type { ProductCardRow } from "@/lib/catalog/types";
import { mediaUrl } from "@/lib/media";
import { WishlistButton } from "./wishlist-button";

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
  };
}

export function ProductCard({ product }: { product: ProductCardData }) {
  const soldOut = product.stock <= 0;
  const lowStock = !soldOut && product.stock <= 5;
  return (
    <article className="group relative flex flex-col" data-price={product.price}>
      <div className="relative aspect-[4/5] overflow-hidden rounded-lg bg-surface">
        <Image
          src={product.imageUrl}
          alt={product.imageAlt}
          fill
          sizes="(min-width: 1024px) 20vw, (min-width: 640px) 33vw, 50vw"
          className="object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03]"
        />
        {product.badge === "flash" ? (
          <Badge tone="sale" className="absolute top-2.5 left-2.5">
            Flash sale
          </Badge>
        ) : product.badge === "new" ? (
          <Badge tone="accent" className="absolute top-2.5 left-2.5">
            New
          </Badge>
        ) : null}
        <WishlistButton productId={product.id} name={product.name} className="absolute top-2 right-2" />
      </div>
      <div className="flex flex-1 flex-col gap-1 pt-3">
        {product.brand ? <p className="text-xs text-muted-foreground">{product.brand}</p> : null}
        <h3 className="line-clamp-2 text-sm leading-snug font-medium">
          <Link href={`/products/${product.slug}`} className="after:absolute after:inset-0 focus-visible:outline-none">
            {product.name}
          </Link>
        </h3>
        {product.rating ? <Rating value={product.rating.value} count={product.rating.count} /> : null}
        <Price price={product.price} compareAt={product.compareAt} className="mt-auto pt-1" />
        {soldOut ? (
          <p className="text-xs font-medium text-destructive">Out of stock</p>
        ) : lowStock ? (
          <p className="text-xs font-medium text-warning">Only {product.stock} left</p>
        ) : null}
      </div>
    </article>
  );
}
