import type { ElementStyle } from "./config";

/** The page elements whose typography can be changed. `key` is what the page marks with data-lp. */
export const TYPO_ELEMENTS = [
  { key: "topper", label: "Announcement bar" },
  { key: "badge", label: "Hero badge" },
  { key: "headline", label: "Hero title" },
  { key: "subheadline", label: "Hero subtitle" },
  { key: "offer", label: "Offer text" },
  { key: "cta", label: "Order buttons" },
  { key: "features_title", label: "Features heading" },
  { key: "features_item", label: "Feature titles" },
  { key: "showcase_title", label: "Showcase heading" },
  { key: "description", label: "Product description" },
  { key: "reviews_title", label: "Reviews heading" },
  { key: "order_title", label: "Order form heading" },
  { key: "package", label: "Package names" },
  { key: "price", label: "Prices" },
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

const stack = (id: string) => `var(--f-${id}), var(--font-body), ui-sans-serif, system-ui, sans-serif`;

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

/**
 * CSS for the saved typography. Only known element keys, validated font ids, hex colours and whole numbers can reach
 * this string, so it is safe to place in a style tag. A setting left empty emits nothing, so the page keeps its own
 * style for it. Rules are plain (unlayered) CSS, so they win over the page's utility classes.
 */
export function landingTypographyCss(
  t: Record<string, ElementStyle> | undefined,
  scope = ".lp-root",
  /** For the editor preview: apply one device's sizes outright instead of through the screen-width media queries. */
  force?: "mobile" | "desktop",
): string {
  const out: string[] = [];
  for (const [key, st] of Object.entries(t ?? {})) {
    if (!KEYS.has(key) || !/^[a-z_]+$/.test(key)) continue;
    const sel = `${scope} [data-lp=${key}]`;
    const shared = [st.font ? `font-family:${stack(st.font)}` : "", st.color ? `color:${st.color}` : ""]
      .filter(Boolean)
      .join(";");
    if (shared) out.push(`${sel}{${shared}}`);
    const m = deviceRules(st.mobile);
    const d = deviceRules(st.desktop);
    if (force) {
      const only = force === "mobile" ? m : d;
      if (only) out.push(`${sel}{${only}}`);
      continue;
    }
    if (m) out.push(`@media ${MOBILE}{${sel}{${m}}}`);
    if (d) out.push(`@media ${DESKTOP}{${sel}{${d}}}`);
  }
  return out.join("\n");
}

/** Font ids used by the saved typography, so the page loads only those faces. */
export function landingFontIds(t: Record<string, ElementStyle> | undefined): string[] {
  const ids = new Set<string>();
  for (const [key, st] of Object.entries(t ?? {})) if (KEYS.has(key) && st.font) ids.add(st.font);
  return [...ids];
}
