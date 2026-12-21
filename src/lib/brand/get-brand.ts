import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { brandSchema, defaultBrand, type Brand } from "@/config/brand";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export const BRAND_CACHE_TAG = "settings:brand";

/**
 * Reads the public `brand` row from the settings table. Admins edit it and the
 * cache tag is revalidated on save. Without Supabase configured, defaults apply.
 */
async function loadStoredBrand(): Promise<Partial<Brand> | null> {
  const supabase = createSupabasePublicClient();
  if (!supabase) return null;
  const { data, error } = await supabase.from("settings").select("value").eq("key", "brand").maybeSingle();
  if (error || !data) return null;
  return data.value as Partial<Brand>;
}

export async function getBrand(): Promise<Brand> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(BRAND_CACHE_TAG);
  const stored = await loadStoredBrand();
  return mergeBrand(stored);
}

export function mergeBrand(stored: Partial<Brand> | null): Brand {
  if (!stored) return defaultBrand;
  const merged = {
    ...defaultBrand,
    ...stored,
    logo: { ...defaultBrand.logo, ...stored.logo },
    colors: { ...defaultBrand.colors, ...stored.colors },
    fonts: { ...defaultBrand.fonts, ...stored.fonts },
    contact: { ...defaultBrand.contact, ...stored.contact },
    social: { ...defaultBrand.social, ...stored.social },
    seo: { ...defaultBrand.seo, ...stored.seo },
  };
  const parsed = brandSchema.safeParse(merged);
  return parsed.success ? parsed.data : defaultBrand;
}
