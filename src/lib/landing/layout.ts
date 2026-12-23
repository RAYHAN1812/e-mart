import {
  BUILTIN_SECTIONS,
  DEFAULT_SECTION_STYLE,
  isCustomSection,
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
  products: "Product block",
  specs: "Specifications",
  box: "What's in the box",
  steps: "Steps (how to use, how to order)",
  compare: "Comparison table",
  cards: "Cards (picture or icon with text)",
  split: "Picture or video beside text",
  video: "Video with description",
};

/** The wording a built-in section starts with. Staff can change or remove all of it. */
const STANDARD_TEXT: Partial<Record<SectionType, { title: string; subtitle?: string }>> = {
  reviews: { title: "What customers say" },
  faq: { title: "Frequently asked questions" },
  order: {
    title: "Fill in the form below to order",
    subtitle: "We’ll call you to confirm the order. Pay Cash on Delivery.",
  },
};

/** A new section: built-in ones start with their standard wording, custom ones are empty. */
export const blankSection = (type: SectionType, id: string, enabled = true): LayoutSection => ({
  id,
  type,
  enabled,
  title: STANDARD_TEXT[type]?.title ?? "",
  subtitle: STANDARD_TEXT[type]?.subtitle ?? "",
  style: { ...DEFAULT_SECTION_STYLE },
  starts_at: "",
  ends_at: "",
  product_source: "featured",
  product_limit: 4,
  product_ids: [],
  body_html: "",
  image_path: "",
  image_alt: "",
  image_w: null,
  image_h: null,
  button_label: "",
  button_url: "",
  items: [],
  compare: { columns: [], rows: [] },
  variant: "auto",
  video_url: "",
  text_styles: {},
});

/** The standard order, used until the page's own order is saved. */
export function defaultLayout(cfg: LandingConfig): LayoutSection[] {
  const base = (type: SectionType, enabled = true) => blankSection(type, type, enabled);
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
    if (!isCustomSection(s.type)) {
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

const COUNTDOWN_LABEL = "অফার শেষ হতে বাকি";

/**
 * Before a blank text meant "not shown", some blanks were drawn with a standard wording. This writes that wording into
 * such a page once, so it looks the same as before and staff can now see, change and remove every one of these texts.
 */
export function fillStandardTexts(cfg: LandingConfig, ctaLabel: string): LandingConfig {
  if (cfg.blank_hides) return cfg;
  return {
    ...cfg,
    blank_hides: true,
    hero: { ...cfg.hero, whatsapp_label: cfg.hero.whatsapp_label || "WhatsApp Order" },
    countdown: { ...cfg.countdown, label: cfg.countdown.label || COUNTDOWN_LABEL },
    features: { ...cfg.features, title_html: cfg.features.title_html || "কেন এই পণ্যটি নিবেন?" },
    showcase: { ...cfg.showcase, title_html: cfg.showcase.title_html || "পণ্যের ছবি ও বিস্তারিত দেখুন" },
    pricing: { ...cfg.pricing, section_title: cfg.pricing.section_title || "প্যাকেজ নির্বাচন করুন" },
    banners: {
      items: cfg.banners.items.map((b) => ({
        ...b,
        countdown_label: b.countdown_label || (b.countdown_enabled ? COUNTDOWN_LABEL : ""),
      })),
    },
    layout: {
      sections: resolveLayout(cfg).map((s) => ({
        ...s,
        title: s.title || STANDARD_TEXT[s.type]?.title || "",
        subtitle: s.subtitle || STANDARD_TEXT[s.type]?.subtitle || "",
        // A button without a link was not shown before.
        ...(s.button_url ? {} : { button_label: "" }),
        // The features section always had an order button; its text now belongs to the section.
        ...(s.type === "features" ? { button_label: ctaLabel, button_url: "#order" } : {}),
      })),
    },
  };
}

/** True when the section should appear: switched on, and for built-ins the older switch is on too. */
export function sectionOn(cfg: LandingConfig, s: LayoutSection): boolean {
  if (!s.enabled) return false;
  return isBuiltin(s.type) ? Boolean(cfg.sections[SHOW_FLAG[s.type]]) : true;
}

const DHAKA = "+06:00";
const at = (v: string) => (v ? new Date(`${v}:00${DHAKA}`).getTime() : NaN);

/** Whether `nowMs` is inside a start/end window given in Dhaka time. An empty side has no limit. */
export function inWindow(w: { starts_at: string; ends_at: string }, nowMs: number): boolean {
  return (!w.starts_at || nowMs >= at(w.starts_at)) && (!w.ends_at || nowMs < at(w.ends_at));
}

/** Switched on and inside its own schedule. The order form is always there. */
export function sectionLive(cfg: LandingConfig, s: LayoutSection, nowMs: number): boolean {
  return s.type === "order" || (sectionOn(cfg, s) && inWindow(s, nowMs));
}

/** Whether the page's limited-time offer is running. Same rule as `landing_campaign_open` in the database. */
export const campaignOpen = (cfg: LandingConfig, nowMs: number) => inWindow(cfg.campaign, nowMs);

/** The next moment something on the page starts or ends, so an open page can refresh itself then. */
export function nextChange(cfg: LandingConfig, nowMs: number): number | null {
  const times = [
    cfg.campaign,
    ...cfg.layout.sections,
    ...cfg.banners.items,
    ...cfg.banners.items.map((b) => ({ starts_at: b.countdown_starts_at, ends_at: b.countdown_ends_at })),
  ]
    .flatMap((w) => [at(w.starts_at), at(w.ends_at)])
    .filter((t) => t > nowMs);
  return times.length ? Math.min(...times) : null;
}

/** The current time, read once per request so every scheduled banner is judged at the same moment. */
export const currentTimeMs = (): number => Date.now();

/** Whether a banner is live at `nowMs`: switched on, has a picture or heading, and inside its Dhaka-time schedule. */
export function bannerLive(b: LandingBanner, nowMs: number): boolean {
  return b.enabled && Boolean(b.image_path || b.heading) && inWindow(b, nowMs);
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
