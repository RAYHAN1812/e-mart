import { normalizeLandingConfig, type LandingConfig } from "./config";
import { fillStandardTexts } from "./layout";

/** What the landing page editor works on. */
export type LandingFormValue = {
  id?: string;
  product_id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string;
  hero_image_path: string;
  video_url: string;
  faqs: { q: string; a: string; enabled?: boolean }[];
  offer_text: string;
  offer_ends_at: string;
  cta_label: string;
  show_reviews: boolean;
  config: LandingConfig;
};

/** Page content as stored in a landing_pages row, a draft or a history entry. */
export type StoredPage = {
  id?: string;
  product_id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string | null;
  hero_image_path: string | null;
  video_url: string | null;
  benefits: unknown;
  faqs: unknown;
  offer_text: string | null;
  offer_ends_at: string | null;
  cta_label: string;
  show_reviews: boolean;
  config: unknown;
};

/** A timestamp for a datetime-local input, in Bangladesh time. */
const toLocalInput = (iso: string | null) =>
  iso ? new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 16) : "";

export function rowToForm(row: StoredPage): LandingFormValue {
  const config = fillStandardTexts(
    normalizeLandingConfig(row.config, {
      benefits: Array.isArray(row.benefits) ? (row.benefits as string[]) : [],
      offer_ends_at: row.offer_ends_at,
      show_reviews: row.show_reviews,
    }),
    row.cta_label,
  );
  return {
    id: row.id,
    product_id: row.product_id,
    slug: row.slug,
    title: row.title,
    headline: row.headline,
    subheadline: row.subheadline ?? "",
    hero_image_path: row.hero_image_path ?? "",
    video_url: row.video_url ?? "",
    faqs: Array.isArray(row.faqs) ? (row.faqs as LandingFormValue["faqs"]) : [],
    offer_text: row.offer_text ?? "",
    offer_ends_at: toLocalInput(row.offer_ends_at),
    cta_label: row.cta_label,
    show_reviews: row.show_reviews,
    config: {
      ...config,
      // Older pages kept the hero text in plain columns; the editor shows it in the rich text boxes.
      hero: {
        ...config.hero,
        title_html: config.hero.title_html || row.headline,
        subtitle_html: config.hero.subtitle_html || (row.subheadline ?? ""),
      },
    },
  };
}
