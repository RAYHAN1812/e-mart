import type { Brand } from "@/config/brand";

/**
 * Categories the store keeps off its home page and out of the admin category list (Admin > Settings > Storefront).
 * Nothing is deleted: the categories, their products and their /c/<slug> pages all stay as they are.
 */
export function isHiddenCategory(brand: Pick<Brand, "hiddenCategories">, slug: string | null | undefined): boolean {
  if (!slug) return false;
  const s = slug.toLowerCase();
  return brand.hiddenCategories.some((h) => h.toLowerCase() === s);
}
