"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { useUiText } from "@/components/ui-settings-provider";
import { langOf } from "@/lib/bn";
import type { Paisa } from "@/lib/money";
import { setBuyNow } from "@/lib/stores/cart";
import { takaOf, trackOrderStart } from "@/lib/tracking/data-layer";

const base =
  "t-btn relative z-10 flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-2 text-[13px] leading-tight font-semibold whitespace-nowrap text-accent-foreground transition-[background-color,transform] duration-150 hover:bg-accent/90 active:scale-[0.98] sm:text-sm";

/**
 * The card's one order button. A product without options goes to the checkout page; a product
 * with options opens its own page, where the shopper picks size or colour and orders.
 */
export function QuickAdd({
  productId,
  variantId,
  slug,
  name,
  price,
  trackingId,
  category,
  brand,
  hasOptions,
  soldOut,
  style,
  text,
}: {
  productId: string;
  variantId?: string;
  slug: string;
  name: string;
  price: Paisa;
  /** For the event of the button: short id (defaults to the product id), category and brand name. */
  trackingId?: string;
  category?: string;
  brand?: string | null;
  hasOptions: boolean;
  soldOut: boolean;
  /** Owner-set button look (Settings → Product Card & Grid). */
  style?: React.CSSProperties;
  /** Own words of that look, instead of the shop's order button text. */
  text?: string;
}) {
  const shop = useUiText();
  const orderLabel = text || shop.orderLabel;
  const router = useRouter();
  if (soldOut) return null;
  const label = `${orderLabel}: ${name}`;
  const content = (
    <>
      <ShoppingBag className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
      <span className="truncate">{orderLabel}</span>
    </>
  );
  if (!variantId || hasOptions)
    return (
      <Link href={`/product/${slug}`} lang={langOf(orderLabel)} aria-label={label} className={base} style={style}>
        {content}
      </Link>
    );
  return (
    <button
      type="button"
      lang={langOf(orderLabel)}
      aria-label={label}
      className={base}
      style={style}
      onClick={() => {
        setBuyNow({ variantId, productId, quantity: 1 });
        trackOrderStart({
          item_id: trackingId ?? productId,
          item_name: name,
          item_brand: brand ?? undefined,
          item_category: category,
          price: takaOf(price),
          quantity: 1,
        });
        router.push("/checkout?now=1");
      }}
    >
      {content}
    </button>
  );
}
