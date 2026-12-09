"use client";
import Link from "next/link";
import { Heart, ShoppingBag, User } from "lucide-react";
import { useCartCount } from "@/lib/stores/cart";
import { wishlistStore } from "@/lib/stores/lists";
import { bnNum } from "@/lib/bn";

function CountBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span
      key={n}
      className="tabular absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 animate-pop place-items-center rounded-full bg-sale px-1 text-[10px] leading-none font-semibold text-white"
    >
      {n > 99 ? "৯৯+" : bnNum(n)}
    </span>
  );
}

export function HeaderActions() {
  const cart = useCartCount();
  const wish = wishlistStore.use().length;
  return (
    <nav aria-label="অ্যাকাউন্ট ও কার্ট" className="flex items-center gap-1">
      <Link
        href="/account"
        className="hidden size-10 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-primary sm:grid"
        aria-label="আমার অ্যাকাউন্ট"
      >
        <User className="size-5" />
      </Link>
      <Link
        href="/wishlist"
        className="relative hidden size-10 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-primary sm:grid"
        aria-label={`উইশলিস্ট, ${bnNum(wish)}টি পণ্য`}
      >
        <Heart className="size-5" />
        <CountBadge n={wish} />
      </Link>
      <Link
        href="/cart"
        className="relative grid size-10 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-primary"
        aria-label={`কার্ট, ${bnNum(cart)}টি পণ্য`}
      >
        <ShoppingBag className="size-5" />
        <CountBadge n={cart} />
      </Link>
    </nav>
  );
}
