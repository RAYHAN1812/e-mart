import Link from "next/link";
import { ShoppingBag } from "lucide-react";

/**
 * The card's one order button. Products with a single variant go straight to the order page for that
 * product; products with options open the product page so the shopper picks size or colour first.
 */
export function QuickAdd({
  variantId,
  slug,
  name,
  hasOptions,
  soldOut,
}: {
  variantId?: string;
  slug: string;
  name: string;
  hasOptions: boolean;
  soldOut: boolean;
}) {
  if (soldOut) return null;
  const href = hasOptions || !variantId ? `/products/${slug}` : `/order?buy=${variantId}&qty=1`;
  return (
    <Link
      href={href}
      aria-label={`অপশন বেছে অর্ডার করুন: ${name}`}
      className="relative z-10 flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-2 text-[13px] leading-tight font-semibold whitespace-nowrap text-accent-foreground transition-[background-color,transform] duration-150 hover:bg-accent/90 active:scale-[0.98] sm:text-sm"
    >
      <ShoppingBag className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
      <span>অপশন বেছে অর্ডার করুন</span>
    </Link>
  );
}
