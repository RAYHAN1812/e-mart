import { z } from "zod";
import { toPaisa } from "@/lib/money";
import type { ProductFilters, ProductSort } from "./types";

export const sortOptions: { value: ProductSort; label: string }[] = [
  { value: "relevance", label: "প্রস্তাবিত" },
  { value: "newest", label: "নতুন আগে" },
  { value: "best", label: "বেশি বিক্রিত" },
  { value: "price_asc", label: "দাম: কম থেকে বেশি" },
  { value: "price_desc", label: "দাম: বেশি থেকে কম" },
  { value: "rating", label: "সেরা রেটিং" },
  { value: "discount", label: "সবচেয়ে বেশি ছাড়" },
];

export const discountOptions = [10, 20, 30, 50];

const num = z.coerce.number().finite().nonnegative().optional().catch(undefined);
const schema = z.object({
  q: z.string().trim().max(100).optional().catch(undefined),
  brand: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .catch(undefined),
  min: num,
  max: num,
  stock: z.literal("1").optional().catch(undefined),
  sale: z.literal("1").optional().catch(undefined),
  rating: z.coerce.number().int().min(1).max(5).optional().catch(undefined),
  discount: z.coerce.number().int().min(1).max(90).optional().catch(undefined),
  c: z
    .string()
    .regex(/^[a-z0-9-]{1,80}$/)
    .optional()
    .catch(undefined),
  sort: z
    .enum(["relevance", "newest", "price_asc", "price_desc", "best", "rating", "discount"])
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).max(500).optional().catch(undefined),
});

/** Parses URL search params (prices in taka) into query filters (prices in paisa). Invalid values are dropped. */
export function parseFilters(params: Record<string, string | string[] | undefined>): ProductFilters {
  const p = schema.parse(params);
  const brands = p.brand === undefined ? undefined : Array.isArray(p.brand) ? p.brand : p.brand.split(",");
  return {
    q: p.q || undefined,
    brandSlugs: brands?.filter(Boolean),
    minPrice: p.min !== undefined ? toPaisa(p.min) : undefined,
    maxPrice: p.max !== undefined ? toPaisa(p.max) : undefined,
    inStock: p.stock === "1" || undefined,
    onSale: p.sale === "1" || undefined,
    minRating: p.rating,
    minDiscount: p.discount,
    categorySlug: p.c,
    sort: p.sort,
    page: p.page ?? 1,
  };
}
