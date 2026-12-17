"use client";
import { createLocalStore } from "./local-store";

export type CartLine = { variantId: string; productId: string; quantity: number };

const isLines = (v: unknown): v is CartLine[] =>
  Array.isArray(v) &&
  v.every(
    (l) =>
      l &&
      typeof l.variantId === "string" &&
      typeof l.productId === "string" &&
      Number.isInteger(l.quantity) &&
      l.quantity > 0,
  );

export const MAX_QTY = 99;
export const cartStore = createLocalStore<CartLine[]>("pasara.cart.v1", [], isLines);

export function addToCart(line: CartLine) {
  cartStore.set((prev) => {
    const existing = prev.find((l) => l.variantId === line.variantId);
    if (existing) {
      return prev.map((l) =>
        l.variantId === line.variantId ? { ...l, quantity: Math.min(l.quantity + line.quantity, MAX_QTY) } : l,
      );
    }
    return [...prev, { ...line, quantity: Math.min(line.quantity, MAX_QTY) }];
  });
}

export function setQuantity(variantId: string, quantity: number) {
  cartStore.set((prev) =>
    quantity <= 0
      ? prev.filter((l) => l.variantId !== variantId)
      : prev.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.min(quantity, MAX_QTY) } : l)),
  );
}

export function clearCart() {
  cartStore.set(() => []);
}

export function useCartCount() {
  return cartStore.use().reduce((n, l) => n + l.quantity, 0);
}

/** "Order now" orders just one product, without touching the cart. It lives here until the order is placed. */
export const buyNowStore = createLocalStore<CartLine[]>("pasara.buynow.v1", [], isLines);

export function setBuyNow(line: CartLine) {
  buyNowStore.set(() => [{ ...line, quantity: Math.min(Math.max(line.quantity, 1), MAX_QTY) }]);
}

export function setBuyNowQuantity(variantId: string, quantity: number) {
  buyNowStore.set((prev) =>
    prev.map((l) => (l.variantId === variantId ? { ...l, quantity: Math.min(Math.max(quantity, 1), MAX_QTY) } : l)),
  );
}

export function clearBuyNow() {
  buyNowStore.set(() => []);
}
