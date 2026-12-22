import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { buildVideoEmbedUrl, normalizeLandingConfig, type LandingConfig } from "./config";

export type LandingPage = {
  id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string | null;
  hero_image_path: string | null;
  video_url: string | null;
  benefits: string[];
  faqs: { q: string; a: string; enabled?: boolean }[];
  offer_text: string | null;
  offer_ends_at: string | null;
  cta_label: string;
  show_reviews: boolean;
  config: LandingConfig;
  product: { slug: string; status: string } | null;
};

type RawLandingRow = Omit<LandingPage, "config"> & { config?: unknown };

export async function getLandingPage(slug: string): Promise<LandingPage | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag("catalog", `landing:${slug}`);
  const db = createSupabasePublicClient();
  if (!db || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;

  // Try selecting with config column first; if migration isn't applied yet, fall back gracefully.
  let row: RawLandingRow | null = null;
  const withConfig = await db
    .from("landing_pages")
    .select(
      "id, slug, title, headline, subheadline, hero_image_path, video_url, benefits, faqs, offer_text, offer_ends_at, cta_label, show_reviews, config, product:products(slug, status)",
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();

  if (withConfig.error && withConfig.error.message.includes("config")) {
    const legacy = await db
      .from("landing_pages")
      .select(
        "id, slug, title, headline, subheadline, hero_image_path, video_url, benefits, faqs, offer_text, offer_ends_at, cta_label, show_reviews, product:products(slug, status)",
      )
      .eq("slug", slug)
      .eq("is_published", true)
      .maybeSingle();
    row = (legacy.data as unknown as RawLandingRow) ?? null;
  } else {
    row = (withConfig.data as unknown as RawLandingRow) ?? null;
  }

  if (!row) return null;
  const benefits = Array.isArray(row.benefits) ? (row.benefits as string[]) : [];
  const faqs = Array.isArray(row.faqs) ? (row.faqs as { q: string; a: string; enabled?: boolean }[]) : [];
  return {
    ...row,
    benefits,
    faqs,
    config: normalizeLandingConfig(row.config, {
      benefits,
      offer_ends_at: row.offer_ends_at,
      show_reviews: row.show_reviews,
    }),
  };
}

/** Turns a YouTube or Facebook video link into an embeddable URL; anything else is not embedded. */
export function embedUrl(url: string | null, opts?: { autoplayMuted?: boolean; loop?: boolean }): string | null {
  return buildVideoEmbedUrl(url, opts);
}

const LANDING_COLUMNS =
  "id, slug, title, headline, subheadline, hero_image_path, video_url, benefits, faqs, offer_text, offer_ends_at, cta_label, show_reviews, config, product:products(slug, status)";

/**
 * Staff preview: reads the page with the signed-in user's session (row-level security lets marketing and
 * product staff see drafts), is never cached, and ignores the published flag. Callers check the permission.
 */
export async function getLandingPagePreview(slug: string): Promise<LandingPage | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const db = await createSupabaseServerClient();
  const { data } = await db.from("landing_pages").select(LANDING_COLUMNS).eq("slug", slug).maybeSingle();
  const row = data as unknown as RawLandingRow | null;
  if (!row) return null;
  const benefits = Array.isArray(row.benefits) ? (row.benefits as string[]) : [];
  const faqs = Array.isArray(row.faqs) ? (row.faqs as { q: string; a: string; enabled?: boolean }[]) : [];
  return {
    ...row,
    benefits,
    faqs,
    config: normalizeLandingConfig(row.config, {
      benefits,
      offer_ends_at: row.offer_ends_at,
      show_reviews: row.show_reviews,
    }),
  };
}
