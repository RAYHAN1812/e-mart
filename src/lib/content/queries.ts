import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { CONTENT_TAG } from "@/lib/catalog/queries";

export type Banner = {
  id: string;
  title: string;
  subtitle: string | null;
  image_path: string;
  mobile_image_path: string | null;
  link_url: string | null;
  cta_label: string | null;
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
    .select("id,title,subtitle,image_path,mobile_image_path,link_url,cta_label,starts_at,ends_at")
    .eq("placement", placement)
    .order("position")
    .throwOnError();
  // Schedule windows are filtered by RLS at query time; the cache lifetime keeps them within minutes.
  return (data ?? []) as Banner[];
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
  const { data } = await db.from("homepage_sections").select("id,kind,title,config").order("position").throwOnError();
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
