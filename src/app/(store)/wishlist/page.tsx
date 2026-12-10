import type { Metadata } from "next";
import { WishlistGrid } from "@/components/store/saved-lists";

export const metadata: Metadata = { title: "Wishlist", robots: { index: false } };

export default function WishlistPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <h1 className="font-display text-3xl font-medium">Wishlist</h1>
      <div className="mt-2">
        <WishlistGrid />
      </div>
    </div>
  );
}
