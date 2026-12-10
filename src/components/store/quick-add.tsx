"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ShoppingBag } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * The card's order button. Products with one variant open the order page for just that product;
 * products with options open the product page to choose size or colour first.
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
  const router = useRouter();
  const base =
    "relative z-10 flex h-9 w-full items-center justify-center gap-2 rounded-md text-sm font-semibold transition-[background-color,transform] duration-150 active:scale-[0.98]";
  if (soldOut) return null;
  if (hasOptions || !variantId)
    return (
      <Link href={`/products/${slug}`} className={cn(base, "border border-primary text-primary hover:bg-primary/5")}>
        অপশন বেছে অর্ডার করুন
      </Link>
    );
  return (
    <button
      type="button"
      onClick={() => router.push(`/checkout?buy=${variantId}&qty=1`)}
      className={cn(base, "bg-accent text-accent-foreground hover:bg-accent/90")}
      aria-label={`অর্ডার করুন: ${name}`}
    >
      <ShoppingBag className="size-4" aria-hidden="true" />
      <span>অর্ডার করুন</span>
    </button>
  );
}
