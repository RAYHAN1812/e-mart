"use client";
import Link from "next/link";
import { ShoppingBag } from "lucide-react";
import { useCartCount } from "@/lib/stores/cart";
import { bnNum } from "@/lib/bn";

function CountBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span
      key={n}
      aria-hidden="true"
      className="tabular absolute -top-1.5 -right-2 grid h-4.5 min-w-4.5 animate-pop place-items-center rounded-full bg-sale px-1 text-[10px] leading-none font-semibold text-white"
    >
      {n > 99 ? "99+" : bnNum(n)}
    </span>
  );
}

export function HeaderActions() {
  const cart = useCartCount();
  return (
    <nav aria-label="Cart" className="flex items-center gap-1 sm:gap-2">
      <Link
        href="/cart"
        className="flex items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors hover:bg-current/10"
      >
        <span className="relative">
          <ShoppingBag className="size-7 text-[var(--header-text,var(--primary))]" aria-hidden="true" />
          <CountBadge n={cart} />
        </span>
        <span className="text-sm font-semibold max-lg:sr-only">Cart</span>
        <span className="sr-only">
          ({cart} {cart === 1 ? "item" : "items"})
        </span>
      </Link>
    </nav>
  );
}
