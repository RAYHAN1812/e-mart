"use client";
import { Heart } from "lucide-react";
import { toggleWishlist, wishlistStore } from "@/lib/stores/lists";
import { cn } from "@/lib/utils";

export function WishlistButton({
  productId,
  name,
  className,
  withLabel = false,
}: {
  productId: string;
  name: string;
  className?: string;
  withLabel?: boolean;
}) {
  const saved = wishlistStore.use().includes(productId);
  return (
    <button
      type="button"
      onClick={() => toggleWishlist(productId)}
      aria-pressed={saved}
      aria-label={withLabel ? undefined : saved ? `${name} উইশলিস্ট থেকে সরান` : `${name} উইশলিস্টে রাখুন`}
      className={cn(
        "relative z-10 grid place-items-center rounded-full transition-colors",
        withLabel
          ? "h-12 grid-flow-col gap-2 border border-input px-5 text-sm font-medium hover:bg-secondary"
          : "size-9 bg-white/90 shadow-sm backdrop-blur transition-transform hover:scale-110 hover:text-sale active:scale-90",
        saved && "text-sale",
        className,
      )}
    >
      <Heart key={String(saved)} className={cn("size-4", saved && "animate-pop fill-current")} aria-hidden="true" />
      {withLabel ? (saved ? "উইশলিস্টে আছে" : "উইশলিস্টে রাখুন") : null}
    </button>
  );
}
