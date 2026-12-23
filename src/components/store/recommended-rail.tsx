"use client";
import { useEffect, useState } from "react";
import type { ProductCardRow } from "@/lib/catalog/types";
import { recentStore } from "@/lib/stores/lists";
import type { GridLook } from "@/lib/ui-settings/defaults";
import { gridListProps } from "@/lib/ui-settings/grid-style";
import { ProductCard, toCardData } from "./product-card";

/** Personalised from recently viewed items when there are any; otherwise shows the server's fallback list. */
export function RecommendedRail({ fallback, look }: { fallback: ProductCardRow[]; look?: GridLook | null }) {
  const custom = look ? gridListProps(look) : null;
  const viewed = recentStore.use();
  const [items, setItems] = useState<ProductCardRow[]>(fallback);
  useEffect(() => {
    if (!viewed.length) return;
    const ctrl = new AbortController();
    fetch(`/api/products/recommend?viewed=${viewed.join(",")}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: ProductCardRow[]) => rows.length >= 4 && setItems(rows))
      .catch(() => {});
    return () => ctrl.abort();
  }, [viewed]);
  return (
    <ul
      style={custom?.style}
      className={
        custom
          ? `${custom.className} pgl-rail`
          : "-mx-4 flex snap-x snap-mandatory [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-4 sm:overflow-visible sm:px-0 lg:grid-cols-5 lg:[&>li:nth-child(n+6)]:hidden sm:[&>li:nth-child(n+7)]:hidden"
      }
    >
      {items.slice(0, 10).map((p) => (
        <li key={p.id} className="w-[44vw] shrink-0 snap-start sm:w-auto">
          <ProductCard product={toCardData(p)} look={look} />
        </li>
      ))}
    </ul>
  );
}
