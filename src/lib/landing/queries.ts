import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";

export type LandingPage = {
  id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string | null;
  hero_image_path: string | null;
  video_url: string | null;
  benefits: string[];
  faqs: { q: string; a: string }[];
  offer_text: string | null;
  offer_ends_at: string | null;
  cta_label: string;
  show_reviews: boolean;
  product: { slug: string; status: string } | null;
};

export async function getLandingPage(slug: string): Promise<LandingPage | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog", `landing:${slug}`);
  const db = createSupabasePublicClient();
  if (!db || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { data } = await db
    .from("landing_pages")
    .select(
      "id, slug, title, headline, subheadline, hero_image_path, video_url, benefits, faqs, offer_text, offer_ends_at, cta_label, show_reviews, product:products(slug, status)",
    )
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle();
  return (data as unknown as LandingPage) ?? null;
}

/** Turns a YouTube or Facebook video link into an embeddable URL; anything else is not embedded. */
export function embedUrl(url: string | null): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("youtube.com")) {
      const id = u.searchParams.get("v") ?? u.pathname.split("/").pop();
      return id ? `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}` : null;
    }
    if (u.hostname === "youtu.be")
      return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(u.pathname.slice(1))}`;
    if (u.hostname.endsWith("facebook.com"))
      return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`;
  } catch {}
  return null;
}
