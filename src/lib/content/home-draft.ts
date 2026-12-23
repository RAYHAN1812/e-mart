import { z } from "zod";
import { isStoredPath } from "@/lib/media-areas";
import { isShopLink } from "./links";

/** What the home page editor changes, as it is kept in the draft: rows of `banners` and `homepage_sections`, in order. */

export const PLACEMENTS = ["hero", "promo_strip", "category", "popup"] as const;
export const TEXT_POSITIONS = ["none", "left", "center", "right"] as const;
export const SECTION_KINDS = [
  "hero",
  "categories",
  "flash_sale",
  "featured",
  "best_sellers",
  "new_arrivals",
  "trending",
  "promo",
  "recommended",
  "testimonials",
  "trust",
  "newsletter",
  "product_list",
  "all_products",
  "social",
  "banner",
  "brands",
] as const;

const words = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => v || null);
const isPicture = (v: string) => isStoredPath(v) || /^\/[\w/.-]+$/.test(v) || /^https:\/\/[^\s]+$/.test(v);
const picture = words(500).refine((v) => !v || isPicture(v), "Use an uploaded picture or its https:// link");
const time = z.iso
  .datetime({ offset: true, error: "A date is not complete" })
  .nullish()
  .transform((v) => v ?? null);

const banner = z.object({
  id: z.guid(),
  placement: z.enum(PLACEMENTS),
  title: words(120),
  subtitle: words(200),
  alt: words(200),
  image_path: picture,
  mobile_image_path: picture,
  text_position: z.enum(TEXT_POSITIONS).default("none"),
  link_url: words(300),
  cta_label: words(40),
  category_id: z
    .guid()
    .nullish()
    .transform((v) => v ?? null),
  starts_at: time,
  ends_at: time,
  is_active: z.boolean(),
});
const section = z.object({
  id: z.guid(),
  kind: z.enum(SECTION_KINDS),
  title: words(80),
  config: z
    .record(z.string().max(40), z.unknown())
    .nullish()
    .transform((v) => v ?? {})
    .refine((c) => JSON.stringify(c).length < 6000, "The texts of a section are too long"),
  is_active: z.boolean(),
});

/** Lets unfinished work through: a draft may miss a picture or have half a link. `problemsOf` decides about publishing. */
export const homeDraftSchema = z.object({
  banners: z.array(banner).max(80, "There is room for 80 banners. Remove old ones first."),
  sections: z.array(section).max(40, "There is room for 40 sections. Remove some first."),
});
export type HomeDraft = z.infer<typeof homeDraftSchema>;
export type BannerDraft = HomeDraft["banners"][number];
export type SectionDraft = HomeDraft["sections"][number];

/** The pictures a section shows. */
const configPictures = (c: Record<string, unknown>) =>
  [c.image_path, c.mobile_image_path].filter((p): p is string => typeof p === "string" && !!p);

export const picturesIn = (d: HomeDraft): string[] => [
  ...new Set([
    ...d.banners.flatMap((b) => [b.image_path, b.mobile_image_path]).filter((p): p is string => !!p),
    ...d.sections.flatMap((s) => configPictures(s.config)),
  ]),
];

export type Problem = { id: string; message: string };
const LINK = "Links start with / or https://.";

/** What stops this draft from going online. Hidden banners and sections may stay unfinished. */
export function problemsOf(d: HomeDraft, categories: { id: string; slug: string }[]): Problem[] {
  const found: Problem[] = [];
  const add = (id: string, name: string, message: string) => found.push({ id, message: `${name}: ${message}` });

  for (const b of d.banners) {
    const name = b.title ? `“${b.title}”` : "A banner without a headline";
    if (!b.title) add(b.id, name, b.placement === "promo_strip" ? "write the announcement." : "give it a headline.");
    if (b.starts_at && b.ends_at && new Date(b.ends_at) <= new Date(b.starts_at))
      add(b.id, name, "the end must be after the start.");
    if (b.category_id && !categories.some((c) => c.id === b.category_id))
      add(b.id, name, "its category no longer exists. Choose another one.");
    if (!b.is_active) continue;
    if (b.placement !== "promo_strip" && !b.image_path) add(b.id, name, "add a picture.");
    if (b.link_url && !isShopLink(b.link_url)) add(b.id, name, LINK);
    if (b.placement !== "promo_strip" && b.cta_label && !b.link_url) add(b.id, name, "the button needs a link.");
  }
  for (const s of d.sections) {
    if (!s.is_active) continue;
    const c = s.config;
    if (s.kind === "product_list") {
      if (!s.title) add(s.id, "A product list", "give it a title.");
      if (c.category_slug && !categories.some((x) => x.slug === c.category_slug))
        add(s.id, s.title ? `“${s.title}”` : "A product list", "its category no longer exists. Choose another one.");
    }
    if (s.kind === "banner") {
      const name = s.title ? `“${s.title}”` : "A picture section";
      if (!configPictures(c).length || !c.image_path) add(s.id, name, "add a picture.");
      if (c.link_url && !isShopLink(String(c.link_url))) add(s.id, name, LINK);
      if (c.cta_label && !c.link_url) add(s.id, name, "the button needs a link.");
    }
  }
  return found;
}
