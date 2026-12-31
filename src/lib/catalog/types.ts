import type { TextStyles } from "./text-style";
import type { Paisa } from "@/lib/money";

export type Category = {
  id: string;
  parent_id: string | null;
  name: string;
  slug: string;
  description: string | null;
  image_path: string | null;
  position: number;
  show_in_nav: boolean;
  seo_title: string | null;
  seo_description: string | null;
};

export type ProductCardRow = {
  id: string;
  slug: string;
  name: string;
  category_id: string;
  category_slug: string;
  category_name: string;
  brand_name: string | null;
  brand_slug: string | null;
  is_featured: boolean;
  rating_avg: number;
  rating_count: number;
  sold_count: number;
  published_at: string | null;
  is_new: boolean;
  variant_id: string;
  price: Paisa;
  regular_price: Paisa;
  compare_at_price: Paisa | null;
  flash_ends_at: string | null;
  variant_count: number;
  available: number;
  image_path: string | null;
  image_alt: string | null;
  discount_pct?: number;
  /** Short numeric id for analytics events, when the product has one. */
  tracking_id?: string;
};

export type ProductVariant = {
  id: string;
  sku: string;
  title: string;
  options: Record<string, string>;
  price: Paisa;
  compare_at_price: Paisa | null;
  is_default: boolean;
  position: number;
  available: number;
};

export type ProductDetail = {
  id: string;
  slug: string;
  name: string;
  short_description: string | null;
  description: string | null;
  package_select: boolean;
  text_style: TextStyles;
  /** Optional lines for the product page; null or blank means not shown. */
  status_line: string | null;
  estimated_delivery_line: string | null;
  warranty: string | null;
  delivery_note: string | null;
  extra_delivery_fee: Paisa;
  delivery_fee_inside: Paisa | null;
  delivery_fee_outside: Paisa | null;
  free_delivery_min_qty: number | null;
  seo_title: string | null;
  seo_description: string | null;
  rating_avg: number;
  rating_count: number;
  category: Category;
  brand: { name: string; slug: string } | null;
  variants: ProductVariant[];
  images: {
    storage_path: string;
    alt: string;
    caption: string | null;
    description: string | null;
    width: number | null;
    height: number | null;
  }[];
  videos: { provider: string; url: string; title: string | null }[];
  specs: { group_name: string; label: string; value: string }[];
  flash: { variant_id: string; sale_price: Paisa; ends_at: string }[];
};

export type ProductSort = "relevance" | "newest" | "price_asc" | "price_desc" | "best" | "rating" | "discount";

export type ProductFilters = {
  categoryIds?: string[];
  brandSlugs?: string[];
  q?: string;
  minPrice?: Paisa;
  maxPrice?: Paisa;
  inStock?: boolean;
  onSale?: boolean;
  minRating?: number;
  minDiscount?: number;
  categorySlug?: string;
  featured?: boolean;
  flashOnly?: boolean;
  excludeIds?: string[];
  sort?: ProductSort;
  page?: number;
  perPage?: number;
};

export type Review = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  is_verified: boolean;
  reply: string | null;
  created_at: string;
  author: string;
};
