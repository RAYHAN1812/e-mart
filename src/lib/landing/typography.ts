import type { ElementStyle, LandingConfig, SectionType } from "./config";

/** The page elements whose typography can be changed. `key` is what the page marks with data-lp. */
export const TYPO_ELEMENTS = [
  { key: "topper", label: "Announcement bar" },
  { key: "badge", label: "Hero badge", noAlign: true },
  { key: "headline", label: "Hero title" },
  { key: "subheadline", label: "Hero subtitle" },
  { key: "offer", label: "Offer text" },
  { key: "cta", label: "Order buttons", noAlign: true },
  { key: "features_title", label: "Features heading" },
  { key: "features_item", label: "Feature titles" },
  { key: "showcase_title", label: "Showcase heading" },
  { key: "description", label: "Product description" },
  { key: "reviews_title", label: "Reviews heading" },
  { key: "order_title", label: "Order form heading" },
  { key: "package", label: "Package names" },
  { key: "price", label: "Prices", noAlign: true },
  { key: "faq_title", label: "FAQ heading" },
  { key: "faq_item", label: "FAQ questions" },
  { key: "custom_title", label: "Custom section headings" },
  { key: "custom_body", label: "Custom section text" },
  { key: "banner_title", label: "Banner headings" },
  { key: "banner_text", label: "Banner text" },
  { key: "footer", label: "Footer text" },
] as const;

export type TypoKey = (typeof TYPO_ELEMENTS)[number]["key"];
const KEYS = new Set<string>(TYPO_ELEMENTS.map((e) => e.key));

/** Matches Tailwind's `sm` breakpoint, where the page switches from its mobile to its desktop sizes. */
const MOBILE = "(max-width: 639.98px)";
const DESKTOP = "(min-width: 640px)";

export const fontStack = (id: string) => `var(--f-${id}), var(--font-body), ui-sans-serif, system-ui, sans-serif`;

/** The texts of one section that can have their own style. The page marks them with data-part. */
export const TEXT_PARTS = {
  title: "Heading",
  subtitle: "Subtitle",
  body: "Description",
  item: "Item titles",
  item_text: "Item texts",
  button: "Button",
} as const;
export type TextPart = keyof typeof TEXT_PARTS;
const HEAD = ["title", "subtitle", "body"] as const;
/** The parts each kind of section shows. */
export const PARTS_OF: Record<SectionType, readonly TextPart[]> = {
  media: [...HEAD, "button"],
  trust: [...HEAD, "item", "item_text", "button"],
  features: [...HEAD, "item", "item_text", "button"],
  showcase: [...HEAD, "button"],
  description: [...HEAD, "button"],
  reviews: [...HEAD, "item_text", "item", "button"],
  faq: [...HEAD, "item", "item_text", "button"],
  order: HEAD,
  text: [...HEAD, "button"],
  image: [...HEAD, "button"],
  products: [...HEAD, "button"],
  specs: [...HEAD, "item", "item_text", "button"],
  box: [...HEAD, "item", "item_text", "button"],
  steps: [...HEAD, "item", "item_text", "button"],
  compare: [...HEAD, "item", "item_text", "button"],
  cards: [...HEAD, "item", "item_text", "button"],
  split: [...HEAD, "button"],
  video: [...HEAD, "button"],
};
/** Id the page gives the hero, which is not in the list of sections. */
export const HERO_ID = "hero";

type Device = ElementStyle["desktop"];
const deviceRules = (d: Device) =>
  [
    d.size != null ? `font-size:${d.size}px` : "",
    d.weight != null ? `font-weight:${d.weight}` : "",
    d.align ? `text-align:${d.align}` : "",
    d.line_height != null ? `line-height:${d.line_height}` : "",
  ]
    .filter(Boolean)
    .join(";");

/** The rules of one text. `!important` on the colour: the page sets its standard colours on the elements themselves. */
function styleRules(sel: string, st: ElementStyle): string[] {
  const out: string[] = [];
  const shared = [st.font ? `font-family:${fontStack(st.font)}` : "", st.color ? `color:${st.color}!important` : ""]
    .filter(Boolean)
    .join(";");
  if (shared) out.push(`${sel}{${shared}}`);
  const m = deviceRules(st.mobile);
  const d = deviceRules(st.desktop);
  if (m) out.push(`@media ${MOBILE}{${sel}{${m}}}`);
  if (d) out.push(`@media ${DESKTOP}{${sel}{${d}}}`);
  return out;
}

type Styled = { id: string; text_styles: Record<string, ElementStyle> };

/** The hero and every section, as things with their own text styles. */
export const styledSections = (cfg: LandingConfig, sections: Styled[] = cfg.layout.sections): Styled[] => [
  { id: HERO_ID, text_styles: cfg.hero.text_styles },
  ...sections,
];

/**
 * CSS for the saved typography: first the styles for a kind of text on the whole page, then each section's own, which
 * win. Only known keys, checked ids, validated font ids, hex colours and whole numbers can reach this string, so it is
 * safe to place in a style tag. A setting left empty emits nothing, so the page keeps its own style for it. Rules are
 * plain (unlayered) CSS, so they win over the page's utility classes.
 */
export function landingTypographyCss(
  t: Record<string, ElementStyle> | undefined,
  sections: Styled[] = [],
  scope = ".lp-root",
): string {
  const out: string[] = [];
  for (const [key, st] of Object.entries(t ?? {}))
    if (KEYS.has(key)) out.push(...styleRules(`${scope} [data-lp=${key}]`, st));
  for (const s of sections) {
    if (!/^[A-Za-z0-9_-]{1,60}$/.test(s.id)) continue;
    for (const [part, st] of Object.entries(s.text_styles))
      if (Object.hasOwn(TEXT_PARTS, part))
        out.push(...styleRules(`${scope} [data-sec="${s.id}"] [data-part=${part}]`, st));
  }
  return out.join("\n");
}

/** Font ids used by the saved typography, so the page loads only those faces. */
export function landingFontIds(cfg: LandingConfig): string[] {
  const all = [cfg.typography, ...styledSections(cfg).map((s) => s.text_styles)].flatMap((t) => Object.values(t));
  return [...new Set([...all.map((st) => st.font), cfg.checkout.font].filter((f) => f !== null))];
}
