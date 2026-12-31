"use client";
import { countOf } from "@/lib/bn";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ProductCardRow } from "@/lib/catalog/types";
import { formatBDT } from "@/lib/money";
import { addToCart } from "@/lib/stores/cart";
import { takaOf, track } from "@/lib/tracking/data-layer";

type Item = Pick<
  ProductCardRow,
  | "id"
  | "slug"
  | "name"
  | "price"
  | "variant_id"
  | "available"
  | "variant_count"
  | "tracking_id"
  | "category_name"
  | "brand_name"
> & {
  image: string | null;
};

export function BoughtTogether({ items }: { items: Item[] }) {
  const buyable = items.filter((i) => i.available > 0 && i.variant_count === 1);
  const [done, setDone] = useState(false);
  if (buyable.length < 2) return null;
  const total = buyable.reduce((s, i) => s + i.price, 0);
  return (
    <div className="rounded-xl border p-5">
      <ul className="flex flex-wrap items-center gap-3">
        {buyable.map((i, n) => (
          <li key={i.id} className="flex items-center gap-3">
            {n > 0 ? <Plus className="size-4 text-muted-foreground" aria-hidden="true" /> : null}
            <Link href={`/product/${i.slug}`} className="flex items-center gap-3">
              <span className="relative size-16 overflow-hidden rounded-md bg-surface">
                {i.image ? <Image src={i.image} alt="" fill sizes="64px" className="object-cover" /> : null}
              </span>
              <span className="max-w-40 text-sm">
                <span className="sm:line-clamp-2">{i.name}</span>
                <span className="tabular text-muted-foreground">{formatBDT(i.price)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t pt-4">
        <p>
          {countOf(buyable.length, "product")}, total price:{" "}
          <span className="tabular font-semibold">{formatBDT(total)}</span>
        </p>
        <Button
          onClick={() => {
            buyable.forEach((i) => addToCart({ variantId: i.variant_id, productId: i.id, quantity: 1 }));
            track(
              "add_to_cart",
              buyable.map((i) => ({
                item_id: i.tracking_id ?? i.id,
                item_name: i.name,
                item_brand: i.brand_name ?? undefined,
                item_category: i.category_name,
                price: takaOf(i.price),
                quantity: 1,
              })),
              { key: `add_to_cart:together:${Date.now()}` },
            );
            setDone(true);
          }}
        >
          {done ? "Added to cart" : `Add all ${buyable.length} to cart`}
        </Button>
      </div>
    </div>
  );
}
