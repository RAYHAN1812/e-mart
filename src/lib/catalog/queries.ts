import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { cleanStyles } from "./text-style";
import type { Category, ProductCardRow, ProductDetail, ProductFilters, Review } from "./types";

export const CATALOG_TAG = "catalog";
export const CONTENT_TAG = "content";

const CARD_COLUMNS =
  "id,slug,name,category_id,category_slug,category_name,brand_name,brand_slug,is_featured,rating_avg,rating_count,sold_count,published_at,is_new,variant_id,price,regular_price,compare_at_price,flash_ends_at,variant_count,available,image_path,image_alt,discount_pct";

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db
    .from("categories")
    .select("id,parent_id,name,slug,description,image_path,position,show_in_nav,seo_title,seo_description")
    .eq("is_active", true)
    .order("position");
  return (data ?? []) as Category[];
}

/** A category and all of its descendants. */
export function descendantIds(categories: Category[], rootId: string): string[] {
  const out = [rootId];
  for (let i = 0; i < out.length; i++) {
    for (const c of categories) if (c.parent_id === out[i]) out.push(c.id);
  }
  return out;
}

export function categoryTrail(categories: Category[], id: string): Category[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const trail: Category[] = [];
  let cur = byId.get(id);
  while (cur && trail.length < 6) {
    trail.unshift(cur);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return trail;
}

export async function listProducts(f: ProductFilters): Promise<{ items: ProductCardRow[]; total: number }> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db) return { items: [], total: 0 };
  const perPage = Math.min(f.perPage ?? 24, 48);
  const page = f.page ?? 1;
  let query = db.from("product_cards").select(CARD_COLUMNS, { count: "exact" });
  if (f.categoryIds?.length) query = query.in("category_id", f.categoryIds);
  if (f.brandSlugs?.length) query = query.in("brand_slug", f.brandSlugs);
  if (f.categorySlug && !f.categoryIds?.length) {
    const cats = await getCategories();
    const root = cats.find((c) => c.slug === f.categorySlug);
    if (root) query = query.in("category_id", descendantIds(cats, root.id));
  }
  if (f.q) {
    const like = f.q.replace(/[%,()*]/g, " ").trim();
    query = query.or(
      `name.ilike.%${like}%,skus.ilike.%${like}%,brand_name.ilike.%${like}%,search_vector.wfts(simple).${f.q.replace(/[,()]/g, " ")}`,
    );
  }
  if (f.minPrice !== undefined) query = query.gte("price", f.minPrice);
  if (f.maxPrice !== undefined) query = query.lte("price", f.maxPrice);
  if (f.inStock) query = query.gt("available", 0);
  if (f.onSale) query = query.not("compare_at_price", "is", null);
  if (f.minRating) query = query.gte("rating_avg", f.minRating);
  if (f.minDiscount) query = query.gte("discount_pct", f.minDiscount);
  if (f.featured) query = query.eq("is_featured", true);
  if (f.flashOnly) query = query.not("flash_ends_at", "is", null);
  if (f.excludeIds?.length) query = query.not("id", "in", `(${f.excludeIds.join(",")})`);
  switch (f.sort) {
    case "newest":
      query = query.order("published_at", { ascending: false, nullsFirst: false });
      break;
    case "price_asc":
      query = query.order("price", { ascending: true });
      break;
    case "price_desc":
      query = query.order("price", { ascending: false });
      break;
    case "best":
      query = query.order("sold_count", { ascending: false });
      break;
    case "discount":
      query = query.order("discount_pct", { ascending: false });
      break;
    case "rating":
      query = query.order("rating_avg", { ascending: false }).order("rating_count", { ascending: false });
      break;
    default:
      query = query.order("is_featured", { ascending: false }).order("sold_count", { ascending: false });
  }
  query = query.order("id").range((page - 1) * perPage, page * perPage - 1);
  const { data, count } = await query;
  return { items: (data ?? []) as ProductCardRow[], total: count ?? 0 };
}

export async function getProductCardsByIds(ids: string[]): Promise<ProductCardRow[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db || ids.length === 0) return [];
  const { data } = await db.from("product_cards").select(CARD_COLUMNS).in("id", ids.slice(0, 48));
  const rows = (data ?? []) as ProductCardRow[];
  return ids.map((id) => rows.find((r) => r.id === id)).filter((r): r is ProductCardRow => !!r);
}

export async function getTrending(limit = 12): Promise<ProductCardRow[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db.rpc("trending_product_ids", { p_days: 14, p_limit: limit });
  const ids = ((data ?? []) as { product_id: string }[]).map((r) => r.product_id);
  if (ids.length >= 4) return getProductCardsByIds(ids);
  // Not enough recent orders yet: fall back to top rated, then featured.
  return (await listProducts({ sort: "rating", perPage: limit })).items;
}

export async function getProductBySlug(slug: string): Promise<ProductDetail | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG, `product:${slug}`);
  const db = createSupabasePublicClient();
  if (!db) return null;
  const { data } = await db
    .from("products")
    .select(
      `id,slug,name,short_description,description,package_select,warranty,delivery_note,extra_delivery_fee,delivery_fee_inside,delivery_fee_outside,free_delivery_min_qty,seo_title,seo_description,rating_avg,rating_count,
       category:categories!inner(id,parent_id,name,slug,description,image_path,position,seo_title,seo_description),
       brand:brands(name,slug),
       variants:product_variants(id,sku,title,options,price,compare_at_price,is_default,position,is_active,inventory:inventory_levels(on_hand,reserved,track_inventory)),
       images:product_images(storage_path,alt,width,height,position),
       videos:product_videos(provider,url,title,position),
       specs:product_specs(group_name,label,value,position)`,
    )
    .eq("slug", slug)
    .eq("status", "active")
    .maybeSingle();
  if (!data) return null;
  type RawVariant = ProductDetail["variants"][number] & {
    is_active: boolean;
    inventory: { on_hand: number; reserved: number; track_inventory: boolean } | null;
  };
  const raw = data as unknown as Omit<ProductDetail, "variants" | "flash"> & { variants: RawVariant[] };
  const variants = raw.variants
    .filter((v) => v.is_active)
    .sort((a, b) => a.position - b.position)
    .map(({ inventory, is_active: _active, ...v }) => ({
      ...v,
      available: !inventory ? 0 : inventory.track_inventory ? Math.max(inventory.on_hand - inventory.reserved, 0) : 999,
    }));
  const { data: flash } = await db
    .from("flash_sale_items")
    .select("variant_id,sale_price,quantity_limit,sold_quantity,sale:flash_sales!inner(starts_at,ends_at,is_active)")
    .in(
      "variant_id",
      variants.map((v) => v.id),
    );
  const now = Date.now();
  type RawFlash = {
    variant_id: string;
    sale_price: number;
    quantity_limit: number | null;
    sold_quantity: number;
    sale: { starts_at: string; ends_at: string; is_active: boolean };
  };
  const activeFlash = ((flash ?? []) as unknown as RawFlash[])
    .filter(
      (f) =>
        f.sale.is_active &&
        Date.parse(f.sale.starts_at) <= now &&
        Date.parse(f.sale.ends_at) > now &&
        (f.quantity_limit === null || f.sold_quantity < f.quantity_limit),
    )
    .map((f) => ({ variant_id: f.variant_id, sale_price: f.sale_price, ends_at: f.sale.ends_at }));
  // Read separately so product pages keep working even if this column isn't in the database yet.
  const styleRow = await db.from("products").select("text_style").eq("id", raw.id).maybeSingle();
  const text_style = styleRow.error ? {} : cleanStyles((styleRow.data as { text_style?: unknown } | null)?.text_style);
  // Same for the two optional product-page lines.
  const linesRow = await db
    .from("products")
    .select("status_line, estimated_delivery_line")
    .eq("id", raw.id)
    .maybeSingle();
  const lines = (linesRow.error ? null : linesRow.data) as {
    status_line: string | null;
    estimated_delivery_line: string | null;
  } | null;
  const byPos = <T extends { position: number }>(a: T, b: T) => a.position - b.position;
  return {
    ...raw,
    text_style,
    status_line: lines?.status_line?.trim() || null,
    estimated_delivery_line: lines?.estimated_delivery_line?.trim() || null,
    images: [...raw.images].sort((a, b) => byPos(a as never, b as never)),
    videos: [...raw.videos].sort((a, b) => byPos(a as never, b as never)),
    specs: [...raw.specs].sort((a, b) => byPos(a as never, b as never)),
    variants,
    flash: activeFlash,
  };
}

export async function getRelatedProducts(productId: string, categoryId: string): Promise<ProductCardRow[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data: rel } = await db
    .from("product_relations")
    .select("related_id")
    .eq("product_id", productId)
    .eq("kind", "related");
  const manual = await getProductCardsByIds(((rel ?? []) as { related_id: string }[]).map((r) => r.related_id));
  if (manual.length >= 4) return manual.slice(0, 8);
  const { data } = await db
    .from("product_cards")
    .select(CARD_COLUMNS)
    .eq("category_id", categoryId)
    .neq("id", productId)
    .order("sold_count", { ascending: false })
    .limit(8);
  const seen = new Set(manual.map((m) => m.id));
  return [...manual, ...((data ?? []) as ProductCardRow[]).filter((r) => !seen.has(r.id))].slice(0, 8);
}

export async function getBoughtTogether(productId: string): Promise<ProductCardRow[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const [{ data: manual }, { data: derived }] = await Promise.all([
    db.from("product_relations").select("related_id").eq("product_id", productId).eq("kind", "bought_together"),
    db.rpc("bought_together_ids", { p_product_id: productId, p_limit: 3 }),
  ]);
  const ids = [
    ...new Set([
      ...((manual ?? []) as { related_id: string }[]).map((r) => r.related_id),
      ...((derived ?? []) as { product_id: string }[]).map((r) => r.product_id),
    ]),
  ].slice(0, 3);
  return getProductCardsByIds(ids);
}

export async function getReviews(productId: string): Promise<Review[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG, `reviews:${productId}`);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db
    .from("reviews")
    .select("id,rating,title,body,is_verified,reply,created_at")
    .eq("product_id", productId)
    .eq("status", "approved")
    .order("created_at", { ascending: false })
    .limit(20);
  return ((data ?? []) as Omit<Review, "author">[]).map((r) => ({ ...r, author: "Verified customer" }));
}

export async function getBrands(): Promise<{ name: string; slug: string }[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db.from("brands").select("name,slug").eq("is_active", true).order("name");
  return (data ?? []) as { name: string; slug: string }[];
}

export type DeliveryZone = {
  code: string;
  name: string;
  base_fee: number;
  free_shipping_threshold: number | null;
  min_days: number;
  max_days: number;
};

export async function getDeliveryZones(): Promise<DeliveryZone[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CATALOG_TAG, "delivery");
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db
    .from("delivery_zones")
    .select("code,name,base_fee,free_shipping_threshold,min_days,max_days")
    .eq("is_active", true)
    .order("position");
  return (data ?? []) as DeliveryZone[];
}

export type CompareSpec = { product_id: string; group_name: string; label: string; value: string };

export async function getSpecsForProducts(ids: string[]): Promise<CompareSpec[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db || ids.length === 0) return [];
  const { data } = await db
    .from("product_specs")
    .select("product_id, group_name, label, value")
    .in("product_id", ids.slice(0, 4))
    .order("position");
  return (data ?? []) as CompareSpec[];
}
