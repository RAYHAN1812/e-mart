"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { setBuyNow } from "@/lib/stores/cart";

const base =
  "relative z-10 flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-2 text-[13px] leading-tight font-semibold whitespace-nowrap text-accent-foreground transition-[background-color,transform] duration-150 hover:bg-accent/90 active:scale-[0.98] sm:text-sm";

/**
 * The card's one order button. A product without options goes straight to /checkout with one of it in
 * the cart; a product with options opens its page so the shopper picks size or colour first.
 */
export function QuickAdd({
  productId,
  variantId,
  slug,
  name,
  hasOptions,
  soldOut,
  style,
}: {
  productId: string;
  variantId?: string;
  slug: string;
  name: string;
  hasOptions: boolean;
  soldOut: boolean;
  /** Owner-set button look (Settings → Product Card & Grid). */
  style?: React.CSSProperties;
}) {
  const router = useRouter();
  if (soldOut) return null;
  const label = `অর্ডার করুন: ${name}`;
  const content = (
    <>
      <ShoppingBag className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
      <span>অর্ডার করুন</span>
    </>
  );
  if (hasOptions || !variantId)
    return (
      <Link href={`/product/${slug}`} lang="bn" aria-label={label} className={base} style={style}>
        {content}
      </Link>
    );
  return (
    <button
      type="button"
      lang="bn"
      aria-label={label}
      className={base}
      style={style}
      onClick={() => {
        setBuyNow({ variantId, productId, quantity: 1 });
        router.push("/checkout?now=1");
      }}
    >
      {content}
    </button>
  );
}
