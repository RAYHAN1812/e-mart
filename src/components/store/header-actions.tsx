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
      className="tabular absolute -top-1.5 -right-2 grid h-4.5 min-w-4.5 animate-pop place-items-center rounded-full bg-sale px-1 text-[10px] leading-none font-semibold text-white"
    >
      {n > 99 ? "৯৯+" : bnNum(n)}
    </span>
  );
}

export function HeaderActions() {
  const cart = useCartCount();
  const wish = wishlistStore.use().length;
  return (
    <nav aria-label="অ্যাকাউন্ট ও কার্ট" className="flex items-center gap-1 sm:gap-2">
      <Link
        href="/account"
        className="hidden items-center gap-2 rounded-md px-2 py-1.5 transition-colors hover:bg-secondary sm:flex"
      >
        <User className="size-6 text-primary" aria-hidden="true" />
        <span className="hidden text-left leading-tight lg:block">
          <span className="block text-[11px] text-muted-foreground">হ্যালো, সাইন ইন</span>
          <span className="block text-sm font-semibold">অ্যাকাউন্ট</span>
        </span>
        <span className="sr-only lg:hidden">আমার অ্যাকাউন্ট</span>
      </Link>
      <Link
        href="/account/orders"
        className="hidden rounded-md px-2 py-1.5 leading-tight transition-colors hover:bg-secondary xl:block"
      >
        <span className="block text-[11px] text-muted-foreground">রিটার্ন ও</span>
        <span className="block text-sm font-semibold">অর্ডার</span>
      </Link>
      <Link
        href="/wishlist"
        className="relative hidden size-10 place-items-center rounded-md transition-colors hover:bg-secondary sm:grid"
        aria-label={`উইশলিস্ট, ${bnNum(wish)}টি পণ্য`}
      >
        <Heart className="size-6 text-primary" />
        <CountBadge n={wish} />
      </Link>
      <Link
        href="/cart"
        className="flex items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors hover:bg-secondary"
        aria-label={`কার্ট, ${bnNum(cart)}টি পণ্য`}
      >
        <span className="relative">
          <ShoppingBag className="size-7 text-primary" />
          <CountBadge n={cart} />
        </span>
        <span className="hidden text-sm font-semibold lg:inline">কার্ট</span>
      </Link>
    </nav>
  );
}
