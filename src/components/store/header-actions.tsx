"use client";
import Link from "next/link";
import { Heart, ShoppingBag, User } from "lucide-react";
import { useCartCount } from "@/lib/stores/cart";
import { wishlistStore } from "@/lib/stores/lists";

function CountBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span
      key={n}
      className="tabular absolute -top-0.5 -right-0.5 grid h-4.5 min-w-4.5 animate-pop place-items-center rounded-full bg-sale px-1 text-[10px] leading-none font-semibold text-white"
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function HeaderActions() {
  const cart = useCartCount();
  const wish = wishlistStore.use().length;
  return (
    <nav aria-label="Account and cart" className="flex items-center gap-1">
      <Link
        href="/account"
        className="hidden size-10 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-primary sm:grid"
        aria-label="Account"
      >
        <User className="size-5" />
      </Link>
      <Link
        href="/wishlist"
        className="relative hidden size-10 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-primary sm:grid"
        aria-label={`Wishlist, ${wish} items`}
      >
        <Heart className="size-5" />
        <CountBadge n={wish} />
      </Link>
      <Link
        href="/cart"
        className="relative grid size-10 place-items-center rounded-full transition-colors hover:bg-secondary hover:text-primary"
        aria-label={`Cart, ${cart} items`}
      >
        <ShoppingBag className="size-5" />
        <CountBadge n={cart} />
      </Link>
    </nav>
  );
}
