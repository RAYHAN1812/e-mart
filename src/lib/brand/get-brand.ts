import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { brandSchema, defaultBrand, type Brand } from "@/config/brand";

export const BRAND_CACHE_TAG = "settings:brand";

/**
 * Loads brand settings. Phase 3 replaces `loadStoredBrand` with a read of the
 * `settings` table; admins edit it and the cache tag is revalidated on save.
 */
async function loadStoredBrand(): Promise<Partial<Brand> | null> {
  return null;
}

export async function getBrand(): Promise<Brand> {
  "use cache";
  cacheLife("hours");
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
