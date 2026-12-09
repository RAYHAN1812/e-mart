"use client";
import { createLocalStore } from "./local-store";

const isIds = (v: unknown): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

export const wishlistStore = createLocalStore<string[]>("pasara.wishlist.v1", [], isIds);
export const recentStore = createLocalStore<string[]>("pasara.recent.v1", [], isIds);
export const compareStore = createLocalStore<string[]>("pasara.compare.v1", [], isIds);

export const COMPARE_LIMIT = 4;

export function toggleWishlist(productId: string) {
  wishlistStore.set((ids) =>
    ids.includes(productId) ? ids.filter((i) => i !== productId) : [productId, ...ids].slice(0, 100),
  );
}

export function rememberViewed(productId: string) {
  recentStore.set((ids) => [productId, ...ids.filter((i) => i !== productId)].slice(0, 20));
}

/** Returns false when the compare list is already full. */
export function toggleCompare(productId: string): boolean {
  let ok = true;
  compareStore.set((ids) => {
    if (ids.includes(productId)) return ids.filter((i) => i !== productId);
    if (ids.length >= COMPARE_LIMIT) {
      ok = false;
      return ids;
    }
    return [...ids, productId];
  });
  return ok;
}
