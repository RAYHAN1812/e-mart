import type { ProductCardRow } from "@/lib/catalog/types";
import { cn } from "@/lib/utils";
import type { GridLook } from "@/lib/ui-settings/defaults";
import { gridListProps, type GridMode } from "@/lib/ui-settings/grid-style";
import { ProductCard, toCardData } from "./product-card";

export function ProductGrid({
  products,
  className,
  look,
  mode,
  first = 0,
  lead = first,
}: {
  products: ProductCardRow[];
  className?: string;
  /** How many pictures are on screen when the page opens and should load at once. */
  first?: number;
  /** How many of those are fetched before everything else. Left out: all of them. */
  lead?: number;
  /** Owner-saved Product Card & Grid look; leave out for the built-in look. */
  look?: GridLook | null;
  /** Pins one screen size (admin preview only). */
  mode?: GridMode;
}) {
  const custom = look ? gridListProps(look, mode) : null;
  return (
    <ul
      className={
        custom
          ? custom.className
          : cn(
              "grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6",
              className,
            )
      }
      style={custom?.style}
    >
      {products.map((p, i) => (
        <li key={p.id} data-reveal="" style={{ "--i": i % 10 } as React.CSSProperties}>
          <ProductCard product={toCardData(p)} look={look} first={i < first} lead={i < lead} />
        </li>
      ))}
    </ul>
  );
}

/** Horizontal scroller on mobile, grid from small screens up. */
export function ProductRail({ products, look }: { products: ProductCardRow[]; look?: GridLook | null }) {
  const custom = look ? gridListProps(look) : null;
  return (
    <ul
      style={custom?.style}
      className={
        custom
          ? `${custom.className} pgl-rail`
          : "-mx-4 flex snap-x snap-mandatory [scrollbar-width:none] gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-3 sm:overflow-visible sm:px-0 lg:grid-cols-5 xl:grid-cols-6 sm:[&>li:nth-child(n+7)]:hidden"
      }
    >
      {products.map((p, i) => (
        <li
          key={p.id}
          data-reveal=""
          style={{ "--i": i + 1 } as React.CSSProperties}
          className="w-[44vw] shrink-0 snap-start sm:w-auto"
        >
          <ProductCard product={toCardData(p)} look={look} />
        </li>
      ))}
    </ul>
  );
}
