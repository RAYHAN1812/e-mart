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
      aria-label={withLabel ? undefined : saved ? `Remove ${name} from wishlist` : `Save ${name} to wishlist`}
      className={cn(
        "relative z-10 grid place-items-center rounded-full transition-colors",
        withLabel
          ? "h-12 grid-flow-col gap-2 border border-input px-5 text-sm font-medium hover:bg-secondary"
          : "size-9 bg-white/90 shadow-sm hover:text-sale",
        saved && "text-sale",
        className,
      )}
    >
      <Heart className={cn("size-4", saved && "fill-current")} aria-hidden="true" />
      {withLabel ? (saved ? "Saved" : "Save to wishlist") : null}
    </button>
  );
}
