"use client";
import { useEffect, useState } from "react";
import type { ProductCardRow } from "@/lib/catalog/types";

/** Loads public product cards for ids kept in the browser (wishlist, recently viewed). */
export function useProductCards(ids: string[]): { items: ProductCardRow[]; loading: boolean } {
  const key = ids.slice(0, 48).join(",");
  const [state, setState] = useState<{ key: string | null; items: ProductCardRow[] }>({ key: null, items: [] });
  useEffect(() => {
    if (!key) return;
    const ctrl = new AbortController();
    fetch(`/api/products/cards?ids=${key}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : []))
      .then((items: ProductCardRow[]) => setState({ key, items }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [key]);
  if (!key) return { items: [], loading: false };
  return { items: state.key === key ? state.items : [], loading: state.key !== key };
}
