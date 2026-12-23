import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { CATALOG_TAG, CONTENT_TAG } from "@/lib/catalog/queries";

export type Banner = {
  id: string;
  title: string;
  subtitle: string | null;
  image_path: string;
  mobile_image_path: string | null;
  link_url: string | null;
  cta_label: string | null;
  /** What the picture shows, for people who can't see it. */
  alt: string | null;
  /** Where the title, subtitle and button stand on the picture; "none" shows the picture alone. */
  text_position: "none" | "left" | "center" | "right";
  /** For a banner on category pages: the one category it is for. */
  category_id: string | null;
};
export type NavItem = { id: string; label: string; url: string; menu: string };
export type HomeSection = { id: string; kind: string; title: string | null; config: Record<string, unknown> };
export type Testimonial = {
  id: string;
  customer_name: string;
  location: string | null;
  body: string;
  rating: number | null;
};
export type Page = {
  slug: string;
  title: string;
  body: unknown;
  seo_title: string | null;
  seo_description: string | null;
  updated_at: string;
};

export async function getBanners(placement: "hero" | "promo_strip" | "category" | "popup"): Promise<Banner[]> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CONTENT_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db
    .from("banners")
    .select("id,title,subtitle,image_path,mobile_image_path,link_url,cta_label,alt,text_position,category_id")
    .eq("placement", placement)
    // The same order as the editor's (liveHome), also when two have the same position.
    .order("position")
    .order("created_at")
    .order("id")
    .throwOnError();
  // Schedule windows are filtered by RLS at query time; the cache lifetime keeps them within minutes.
  return (data ?? []) as Banner[];
}

export type ShopBrand = { name: string; slug: string; logo_path: string | null };

/** Active brands with at least one product in the shop. */
export async function getShopBrands(): Promise<ShopBrand[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CATALOG_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db
    .from("brands")
    .select("name,slug,logo_path,products!inner(id)")
    .eq("is_active", true)
    .eq("products.status", "active")
    .limit(1, { referencedTable: "products" })
    .order("name")
    .throwOnError();
  return (data ?? []).map(({ name, slug, logo_path }) => ({ name, slug, logo_path }));
}

export async function getNavigation(): Promise<NavItem[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CONTENT_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db.from("navigation_items").select("id,label,url,menu").order("position").throwOnError();
  return (data ?? []) as NavItem[];
}

/** Active homepage sections in order; null only when the database isn't set up (the default layout applies). */
export async function getHomeSections(): Promise<HomeSection[] | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag(CONTENT_TAG);
  const db = createSupabasePublicClient();
  if (!db) return null;
  const { data } = await db
    .from("homepage_sections")
    .select("id,kind,title,config")
    .order("position")
    .order("id")
    .throwOnError();
  return (data ?? []) as HomeSection[];
}

export async function getTestimonials(): Promise<Testimonial[]> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CONTENT_TAG);
  const db = createSupabasePublicClient();
  if (!db) return [];
  const { data } = await db
    .from("testimonials")
    .select("id,customer_name,location,body,rating")
    .order("position")
    .limit(6)
    .throwOnError();
  return (data ?? []) as Testimonial[];
}

export async function getPage(slug: string): Promise<Page | null> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CONTENT_TAG, `page:${slug}`);
  const db = createSupabasePublicClient();
  if (!db) return null;
  const { data } = await db
    .from("pages")
    .select("slug,title,body,seo_title,seo_description,updated_at")
    .eq("slug", slug)
    .maybeSingle()
    .throwOnError();
  return (data as Page) ?? null;
}
