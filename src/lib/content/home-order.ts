import type { HomeSection } from "./queries";

/**
 * Whether "All products" is the first thing on the home page, so its first pictures are on screen at once. A slider
 * without pictures shows nothing and doesn't count. With a banner (or anything else) above, the products come later.
 */
export function productsComeFirst(layout: Pick<HomeSection, "kind">[], hasSlides: boolean) {
  return layout.find((s) => s.kind !== "hero" || hasSlides)?.kind === "all_products";
}
