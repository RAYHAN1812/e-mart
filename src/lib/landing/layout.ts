import {
  BUILTIN_SECTIONS,
  type LandingBanner,
  type LandingConfig,
  type LayoutSection,
  type SectionType,
} from "./config";

type Builtin = (typeof BUILTIN_SECTIONS)[number];
const isBuiltin = (t: SectionType): t is Builtin => (BUILTIN_SECTIONS as readonly string[]).includes(t);

/** The older on/off switch of each built-in section (Trust Badges & Section Visibility). */
export const SHOW_FLAG: Record<Builtin, keyof LandingConfig["sections"]> = {
  media: "show_media",
  trust: "show_trust",
  features: "show_features",
  showcase: "show_showcase",
  description: "show_description",
  reviews: "show_reviews",
  faq: "show_faq",
};

export const SECTION_LABELS: Record<SectionType, string> = {
  media: "Banner image and video",
  trust: "Trust badges",
  features: "Features",
  showcase: "Product showcase gallery",
  description: "Product description",
  reviews: "Customer reviews",
  order: "Order form",
  faq: "Frequently asked questions",
  text: "Custom text section",
  image: "Custom image section",
};

/** The standard order, used until the page's own order is saved. */
export function defaultLayout(cfg: LandingConfig): LayoutSection[] {
  const base = (type: SectionType, enabled = true): LayoutSection => ({
    id: type,
    type,
    enabled,
    title: "",
    body_html: "",
    image_path: "",
    image_alt: "",
    button_label: "",
    button_url: "",
  });
  const flag = (t: Builtin) => Boolean(cfg.sections[SHOW_FLAG[t]]);
  return [
    base("media", flag("media")),
    base("trust", flag("trust")),
    base("features", flag("features")),
    base("showcase", flag("showcase")),
    base("description", flag("description")),
    base("reviews", flag("reviews")),
    base("order"),
    base("faq", flag("faq")),
  ];
}

/** The saved order with repairs: each built-in once, and the order form always present and on. */
export function resolveLayout(cfg: LandingConfig): LayoutSection[] {
  const saved = cfg.layout.sections;
  if (!saved.length) return defaultLayout(cfg);
  const seen = new Set<SectionType>();
  const out: LayoutSection[] = [];
  for (const s of saved) {
    if (s.type !== "text" && s.type !== "image") {
      if (seen.has(s.type)) continue;
      seen.add(s.type);
    }
    out.push(s.type === "order" ? { ...s, enabled: true } : s);
  }
  if (!seen.has("order")) {
    const faq = out.findIndex((s) => s.type === "faq");
    const order = defaultLayout(cfg).find((s) => s.type === "order")!;
    out.splice(faq === -1 ? out.length : faq, 0, order);
  }
  return out;
}

/** True when the section should appear: switched on, and for built-ins the older switch is on too. */
export function sectionOn(cfg: LandingConfig, s: LayoutSection): boolean {
  if (!s.enabled) return false;
  return isBuiltin(s.type) ? Boolean(cfg.sections[SHOW_FLAG[s.type]]) : true;
}

/** The current time, read once per request so every scheduled banner is judged at the same moment. */
export const currentTimeMs = (): number => Date.now();

const DHAKA = "+06:00";
const at = (v: string) => (v ? new Date(`${v}:00${DHAKA}`).getTime() : NaN);

/** Whether a banner is live at `nowMs`: switched on, has an image, and inside its Dhaka-time schedule. */
export function bannerLive(b: LandingBanner, nowMs: number): boolean {
  if (!b.enabled || !b.image_path) return false;
  const start = at(b.starts_at);
  const end = at(b.ends_at);
  if (!Number.isNaN(start) && nowMs < start) return false;
  if (!Number.isNaN(end) && nowMs >= end) return false;
  return true;
}

/**
 * A banner's own countdown: switched on, inside its start/end window, and counting to the countdown end
 * (or the banner's end when no countdown end is set). Returns the target as an ISO instant, or null for no countdown.
 */
export function bannerCountdown(b: LandingBanner, nowMs: number): { endsAtIso: string; label: string } | null {
  if (!b.countdown_enabled) return null;
  const target = at(b.countdown_ends_at || b.ends_at);
  if (Number.isNaN(target) || target <= nowMs) return null;
  const from = at(b.countdown_starts_at);
  if (!Number.isNaN(from) && nowMs < from) return null;
  return { endsAtIso: new Date(target).toISOString(), label: b.countdown_label };
}

export function bannersAt(cfg: LandingConfig, position: LandingBanner["position"], nowMs: number): LandingBanner[] {
  return cfg.banners.items.filter((b) => b.position === position && bannerLive(b, nowMs));
}
