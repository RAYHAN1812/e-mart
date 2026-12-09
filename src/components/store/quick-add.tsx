"use client";
import Link from "next/link";
import { useState } from "react";
import { Check, Plus, ShoppingBag } from "lucide-react";
import { addToCart } from "@/lib/stores/cart";
import { showToast } from "@/lib/stores/toast";
import { cn } from "@/lib/utils";

/**
 * The card's quick action. Products with one variant go straight into the cart;
 * products with options link to the product page to choose them.
 */
export function QuickAdd({
  productId,
  variantId,
  slug,
  name,
  image,
  hasOptions,
  soldOut,
}: {
  productId: string;
  variantId?: string;
  slug: string;
  name: string;
  image: string;
  hasOptions: boolean;
  soldOut: boolean;
}) {
  const [done, setDone] = useState(false);
  const base =
    "relative z-10 flex h-10 w-full items-center justify-center gap-2 rounded-full text-sm font-medium shadow-lg transition-[background-color,transform] duration-200 active:scale-95";
  if (soldOut) return null;
  if (hasOptions || !variantId)
    return (
      <Link href={`/products/${slug}`} className={cn(base, "bg-background/95 text-foreground hover:bg-background")}>
        অপশন বাছুন
      </Link>
    );
  return (
    <button
      type="button"
      onClick={() => {
        addToCart({ productId, variantId, quantity: 1 });
        setDone(true);
        setTimeout(() => setDone(false), 1600);
        showToast({ title: "কার্টে যোগ হয়েছে", body: name, image, href: "/cart", action: "কার্ট দেখুন" });
      }}
      className={cn(base, "bg-primary text-primary-foreground hover:bg-primary/90")}
      aria-label={`${name} কার্টে যোগ করুন`}
    >
      {done ? (
        <Check className="size-4 animate-pop" aria-hidden="true" />
      ) : (
        <>
          <ShoppingBag className="size-4" aria-hidden="true" />
          <span>কার্টে যোগ করুন</span>
          <Plus className="size-3.5 opacity-70" aria-hidden="true" />
        </>
      )}
    </button>
  );
}
