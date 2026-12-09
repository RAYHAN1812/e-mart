"use client";
import { useSyncExternalStore } from "react";

/**
 * Tiny localStorage-backed store shared across tabs. Used for the guest cart, wishlist,
 * recently viewed and compare lists. Signed-in carts and wishlists also sync to the database.
 */
export function createLocalStore<T>(key: string, fallback: T, validate: (v: unknown) => v is T) {
  const listeners = new Set<() => void>();
  let cache: T | undefined;

  const read = (): T => {
    if (cache !== undefined) return cache;
    if (typeof window === "undefined") return fallback;
    try {
      const raw = window.localStorage.getItem(key);
      const parsed: unknown = raw ? JSON.parse(raw) : fallback;
      cache = validate(parsed) ? parsed : fallback;
    } catch {
      cache = fallback;
    }
    return cache;
  };

  const write = (next: T) => {
    cache = next;
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
    } catch {
      // Storage full or blocked: keep the in-memory value for this tab.
    }
    listeners.forEach((l) => l());
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", (e) => {
      if (e.key === key) {
        cache = undefined;
        listeners.forEach((l) => l());
      }
    });
  }

  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => listeners.delete(l);
  };

  return {
    get: read,
    set: (fn: (prev: T) => T) => write(fn(read())),
    use: () => useSyncExternalStore(subscribe, read, () => fallback),
  };
}
