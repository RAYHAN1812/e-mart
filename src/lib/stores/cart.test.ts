import { beforeEach, describe, expect, it } from "vitest";
import { addToCart, cartStore, clearCart, setQuantity } from "./cart";
import { COMPARE_LIMIT, compareStore, toggleCompare, toggleWishlist, wishlistStore } from "./lists";

beforeEach(() => {
  clearCart();
  compareStore.set(() => []);
  wishlistStore.set(() => []);
});

describe("cart store", () => {
  it("merges quantities for the same variant and caps at 99", () => {
    addToCart({ variantId: "v1", productId: "p1", quantity: 2 });
    addToCart({ variantId: "v1", productId: "p1", quantity: 98 });
    expect(cartStore.get()).toEqual([{ variantId: "v1", productId: "p1", quantity: 99 }]);
  });
  it("removes a line when quantity reaches zero", () => {
    addToCart({ variantId: "v1", productId: "p1", quantity: 1 });
    setQuantity("v1", 0);
    expect(cartStore.get()).toEqual([]);
  });
  it("persists to localStorage", () => {
    addToCart({ variantId: "v2", productId: "p2", quantity: 1 });
    expect(JSON.parse(localStorage.getItem("pasara.cart.v1")!)).toHaveLength(1);
  });
});

describe("lists", () => {
  it("toggles wishlist items", () => {
    toggleWishlist("p1");
    expect(wishlistStore.get()).toEqual(["p1"]);
    toggleWishlist("p1");
    expect(wishlistStore.get()).toEqual([]);
  });
  it("limits comparisons", () => {
    for (let i = 0; i < COMPARE_LIMIT; i++) expect(toggleCompare(`p${i}`)).toBe(true);
    expect(toggleCompare("extra")).toBe(false);
    expect(compareStore.get()).toHaveLength(COMPARE_LIMIT);
  });
});
