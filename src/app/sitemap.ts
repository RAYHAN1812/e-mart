import type { MetadataRoute } from "next";
import { cacheLife, cacheTag } from "next/cache";
import { pageTitles } from "@/lib/content/default-pages";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { publicEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CATALOG_TAG);
  const fixed: MetadataRoute.Sitemap = [
    { url: `${base}/`, changeFrequency: "daily", priority: 1 },
    { url: `${base}/products`, changeFrequency: "daily", priority: 0.8 },
    { url: `${base}/categories`, changeFrequency: "weekly", priority: 0.6 },
    { url: `${base}/offers`, changeFrequency: "daily", priority: 0.7 },
    { url: `${base}/flash-sale`, changeFrequency: "daily", priority: 0.6 },
    ...Object.keys(pageTitles).map((p) => ({
      url: `${base}/${p}`,
      changeFrequency: "monthly" as const,
      priority: 0.3,
    })),
  ];
  const db = createSupabasePublicClient();
  if (!db) return fixed;
  const [{ data: products }, { data: categories }] = await Promise.all([
    db
      .from("products")
      .select("slug, updated_at")
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .limit(45000),
    db.from("categories").select("slug, updated_at").eq("is_active", true),
  ]);
  return [
    ...fixed,
    ...(categories ?? []).map((c) => ({
      url: `${base}/c/${encodeURIComponent(c.slug)}`,
      lastModified: c.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...(products ?? []).map((p) => ({
      url: `${base}/product/${encodeURIComponent(p.slug)}`,
      lastModified: p.updated_at,
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
