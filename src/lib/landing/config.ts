import { z } from "zod";
import { BENGALI_FONTS, ENGLISH_FONTS } from "@/lib/typography/catalog";
import { cleanTexts, MAX_LANDING_TEXT } from "./texts";
import { sanitizeRichText } from "./rich-text";

const hexColor = z
  .string()
  .trim()
  .regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex color like #006B43")
  .transform((v) => v.toUpperCase());

const optionalHex = hexColor.nullable().default(null);

const safeMediaPath = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) =>
      !v ||
      /^https:\/\/[^\s]+$/.test(v) ||
      /^\/(?!\/)[A-Za-z0-9/_.-]+$/.test(v) ||
      /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)*$/.test(v),
    "Use an uploaded image, a site path like /samples/hero.jpg, or an https:// link",
  );

export const FEATURE_ICONS = [
  "check",
  "shield",
  "truck",
  "sparkles",
  "zap",
  "award",
  "heart",
  "star",
  "clock",
  "thumbs-up",
  "package",
  "leaf",
  "badge-percent",
  "refresh",
  "undo",
  "headphones",
  "cart",
  "edit",
  "phone",
  "home",
  "wallet",
  "gift",
  "tick",
  "none",
] as const;
export type FeatureIcon = (typeof FEATURE_ICONS)[number];

export const TRUST_ICONS = ["truck", "shield", "undo", "clock", "award", "headphones", "check", "package"] as const;
export type TrustIcon = (typeof TRUST_ICONS)[number];

export const LANDING_THEME_PRESETS = [
  {
    id: "brand",
    name: "Sadid Green",
    bg_color: "#F7FAF8",
    card_bg_color: "#FFFFFF",
    text_color: "#112018",
    muted_color: "#52635A",
    cta_bg_color: "#FF7900",
    cta_text_color: "#1A1A1A",
    accent_color: "#006B43",
  },
  {
    id: "clean-white",
    name: "Clean White",
    bg_color: "#FFFFFF",
    card_bg_color: "#F8FAFC",
    text_color: "#0F172A",
    muted_color: "#475569",
    cta_bg_color: "#E11D48",
    cta_text_color: "#FFFFFF",
    accent_color: "#0F766E",
  },
  {
    id: "warm-offer",
    name: "Warm Cream",
    bg_color: "#FFFBEB",
    card_bg_color: "#FFFFFF",
    text_color: "#1C1917",
    muted_color: "#57534E",
    cta_bg_color: "#EA580C",
    cta_text_color: "#FFFFFF",
    accent_color: "#B45309",
  },
  {
    id: "flash-red",
    name: "Flash Offer",
    bg_color: "#FFF5F5",
    card_bg_color: "#FFFFFF",
    text_color: "#1F1215",
    muted_color: "#6B4F53",
    cta_bg_color: "#DC2626",
    cta_text_color: "#FFFFFF",
    accent_color: "#991B1B",
  },
  {
    id: "ocean-blue",
    name: "Ocean Blue",
    bg_color: "#F0F9FF",
    card_bg_color: "#FFFFFF",
    text_color: "#0C2135",
    muted_color: "#47627A",
    cta_bg_color: "#0284C7",
    cta_text_color: "#FFFFFF",
    accent_color: "#0369A1",
  },
  {
    id: "dark-luxe",
    name: "Dark Luxe",
    bg_color: "#0F172A",
    card_bg_color: "#1E293B",
    text_color: "#F8FAFC",
    muted_color: "#CBD5E1",
    cta_bg_color: "#F59E0B",
    cta_text_color: "#111827",
    accent_color: "#10B981",
  },
] as const;

export const landingFeatureSchema = z.object({
  id: z.string().min(1).max(60),
  icon: z.enum(FEATURE_ICONS).catch("check"),
  title: z.string().trim().min(1).max(160),
  description: z.string().trim().max(400).optional().default(""),
});

export const showcaseImageSchema = z.object({
  path: safeMediaPath.refine((v) => v.length > 0, "Image path required"),
  alt: z.string().trim().max(200).optional().default(""),
});

export const trustItemSchema = z.object({
  icon: z.enum(TRUST_ICONS).catch("shield"),
  title: z.string().trim().min(1).max(80),
  subtitle: z.string().trim().max(120).optional().default(""),
});

export const MAX_PACKS = 50;
export const MAX_PACK_QUANTITY = 99;

/** One pack card, written by staff for one landing page. Unfinished packs can be kept in a draft. */
export const pricingTierSchema = z.object({
  id: z.string().min(1).max(60),
  label: z.string().trim().max(80).default(""),
  /** The optional description. */
  subtitle: z.string().trim().max(300).optional().default(""),
  badge: z.string().trim().max(40).optional().default(""),
  /** Which product option is sent. Empty: the product's default option. */
  variant_id: z.string().uuid().optional().or(z.literal("")),
  /** Pieces in the pack; null while staff haven't written it. */
  quantity: z.coerce.number().int().min(1).max(MAX_PACK_QUANTITY).nullable().default(1),
  /** What the whole pack costs, in paisa. null only on older pages, where the price came from the product. */
  price: z.number().int().min(1).max(999_999_999).nullable().default(null),
  /** Struck-through price of the whole pack, in paisa. */
  original_price: z.number().int().min(1).max(999_999_999).nullable().default(null),
  /** An older badge that promised nothing at checkout. Not shown any more. */
  free_delivery_badge: z.boolean().optional().default(false),
  /** Checkout charges no delivery for this pack. The database reads it from the published page. */
  free_delivery: z.boolean().optional().default(false),
  is_default: z.boolean().optional().default(false),
  /** false hides the package from shoppers without deleting it. */
  enabled: z.boolean().optional().default(true),
});

/** A customer review written by staff for one landing page. Hidden from visitors until `published` is switched on. */
export const landingReviewSchema = z.object({
  id: z.string().min(1).max(60),
  name: z.string().trim().min(1).max(80),
  text: z.string().trim().min(1).max(600),
  rating: z.coerce.number().int().min(1).max(5).default(5),
  image_path: safeMediaPath.optional().default(""),
  published: z.boolean().default(false),
});
export type LandingReview = z.infer<typeof landingReviewSchema>;

/** A link a banner or button may use: this page's order form, a site path, or an https address. */
const safeLink = z
  .string()
  .trim()
  .max(500)
  .refine(
    (v) => !v || v === "#order" || /^https:\/\/[^\s]+$/.test(v) || /^\/(?!\/)[A-Za-z0-9/_.?=&#%-]*$/.test(v),
    "Use #order, a site path like /products, or an https:// link",
  );

const isRealDateTime = (v: string) => {
  const d = new Date(`${v}:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 16) === v;
};

/** Local Dhaka time as typed in a datetime-local box: 2026-12-25T18:30. Empty means no limit. */
const dhakaDateTime = z
  .string()
  .trim()
  .regex(/^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})?$/, "Use a date and time")
  .refine((v) => !v || isRealDateTime(v), "That date does not exist")
  .optional()
  .default("");

/** Per-element typography. Every value is optional: empty keeps the page's own style for that element. */
export const TYPO_FONT_IDS = [...BENGALI_FONTS, ...ENGLISH_FONTS].map((f) => f.id) as [string, ...string[]];
export const TYPO_WEIGHTS = [400, 500, 600, 700, 800] as const;
const deviceStyleSchema = z.object({
  size: z.coerce.number().int().min(10).max(96).nullable().default(null),
  weight: z.coerce
    .number()
    .refine((n) => (TYPO_WEIGHTS as readonly number[]).includes(n), "Weight must be 400 to 800")
    .nullable()
    .default(null),
  align: z.enum(["left", "center", "right"]).nullable().default(null),
  /** Unitless multiplier, 1 to 3 (for example 1.4). */
  line_height: z.coerce.number().min(1).max(3).nullable().default(null),
});
export const elementStyleSchema = z.object({
  font: z.enum(TYPO_FONT_IDS).nullable().default(null),
  color: hexColor.nullable().default(null),
  desktop: deviceStyleSchema.default({ size: null, weight: null, align: null, line_height: null }),
  mobile: deviceStyleSchema.default({ size: null, weight: null, align: null, line_height: null }),
});
export type ElementStyle = z.infer<typeof elementStyleSchema>;

/** Own text style per part of one section, by part name (see TEXT_PARTS in typography.ts). */
const textStylesSchema = z.record(z.string().regex(/^[a-z_]{2,30}$/), elementStyleSchema).default({});

/** Sections the page can show. The order form and the hero cannot be removed. */
export const BUILTIN_SECTIONS = ["media", "trust", "features", "showcase", "description", "reviews", "faq"] as const;
/** Sections staff add themselves, as many as they like. */
export const CUSTOM_SECTIONS = [
  "text",
  "image",
  "products",
  "specs",
  "box",
  "steps",
  "compare",
  "cards",
  "split",
  "video",
] as const;
export const SECTION_TYPES = [...BUILTIN_SECTIONS, "order", ...CUSTOM_SECTIONS] as const;
export type SectionType = (typeof SECTION_TYPES)[number];
export const isCustomSection = (t: SectionType) => (CUSTOM_SECTIONS as readonly string[]).includes(t);

const columns = (max: number) => z.coerce.number().int().min(1).max(max).nullable().default(null);

const px = (min: number, max: number) => z.coerce.number().int().min(min).max(max).nullable().default(null);
export const IMAGE_RATIOS = ["1/1", "4/3", "3/4", "3/2", "16/9", "9/16", "21/9"] as const;

/** Spacing, picture, button and colours of one section on one kind of screen. null keeps the page's own look. */
export const deviceLookSchema = z.object({
  pad_top: px(0, 240),
  pad_bottom: px(0, 240),
  pad_side: px(0, 160),
  margin_top: px(0, 240),
  margin_bottom: px(0, 240),
  /** Space between the parts of the section, and between its cards. */
  gap: px(0, 120),
  content_width: px(280, 1600),
  align: z.enum(["left", "center", "right"]).nullable().default(null),
  /** Picture width in percent of its place, height in pixels. */
  img_width: px(10, 100),
  img_height: px(40, 1200),
  img_ratio: z.enum(IMAGE_RATIOS).nullable().default(null),
  img_fit: z.enum(["cover", "contain"]).nullable().default(null),
  img_position: z.enum(["left", "center", "right", "top", "bottom"]).nullable().default(null),
  btn_size: z.enum(["small", "medium", "large"]).nullable().default(null),
  btn_width: z.enum(["auto", "half", "full"]).nullable().default(null),
  btn_shape: z.enum(["square", "rounded", "pill"]).nullable().default(null),
  btn_align: z.enum(["left", "center", "right"]).nullable().default(null),
  bg_color: optionalHex,
  text_color: optionalHex,
});
export type DeviceLook = z.infer<typeof deviceLookSchema>;
export const DEFAULT_DEVICE_LOOK: DeviceLook = deviceLookSchema.parse({});

/** Look of one section. Every value is optional; empty keeps the page's own look. */
export const sectionStyleSchema = z.object({
  bg_color: optionalHex,
  text_color: optionalHex,
  bg_image_path: safeMediaPath.optional().default(""),
  /** How strongly the background colour covers the background picture, in percent. */
  bg_overlay: z.coerce.number().int().min(0).max(95).default(50),
  /** true: the background runs edge to edge. false: it stays inside the content width. */
  full_bleed: z.boolean().default(true),
  padding: z.enum(["auto", "none", "small", "medium", "large"]).default("auto"),
  width: z.enum(["auto", "narrow", "normal", "wide"]).default("auto"),
  align: z.enum(["auto", "left", "center", "right"]).default("auto"),
  show_on: z.enum(["all", "mobile", "desktop"]).default("all"),
  /** Cards per row, for sections that show cards. */
  cols_mobile: columns(2),
  cols_tablet: columns(4),
  cols_desktop: columns(6),
  /** Colour of the section's own button. Empty follows the page's order button. */
  button_bg: optionalHex,
  /** Own values for phones and for larger screens; they win over the settings above. */
  mobile: deviceLookSchema.default(DEFAULT_DEVICE_LOOK),
  desktop: deviceLookSchema.default(DEFAULT_DEVICE_LOOK),
});
export type SectionStyle = z.infer<typeof sectionStyleSchema>;
export const DEFAULT_SECTION_STYLE: SectionStyle = {
  bg_color: null,
  text_color: null,
  bg_image_path: "",
  bg_overlay: 50,
  full_bleed: true,
  padding: "auto",
  width: "auto",
  align: "auto",
  show_on: "all",
  cols_mobile: null,
  cols_tablet: null,
  cols_desktop: null,
  button_bg: null,
  mobile: DEFAULT_DEVICE_LOOK,
  desktop: DEFAULT_DEVICE_LOOK,
};

/** Where a product block takes its products from. Every source is real shop data. */
export const PRODUCT_SOURCES = ["featured", "best", "newest", "related", "sale", "picked"] as const;
export type ProductSource = (typeof PRODUCT_SOURCES)[number];

/** A video the page can show: YouTube or Facebook. */
const videoLink = z
  .string()
  .trim()
  .max(500)
  .refine((v) => !v || buildVideoEmbedUrl(v) !== null, "Use a YouTube or Facebook video link");

const imageSize = z.coerce.number().int().min(1).max(20000).nullable().default(null);

export const MAX_SECTIONS = 40;
export const MAX_ITEMS = 100;
export const MAX_COMPARE_COLUMNS = 6;
/** One row, card, step or thing in the box. Which fields show depends on the kind of section. */
export const sectionItemSchema = z.object({
  id: z.string().min(1).max(60),
  icon: z.enum(FEATURE_ICONS).catch("none").default("none"),
  title: z.string().trim().max(160).default(""),
  text: z.string().trim().max(800).default(""),
  /** Specifications: the value and its optional unit. */
  value: z.string().trim().max(200).default(""),
  unit: z.string().trim().max(30).default(""),
  /** What's in the box: how many of it. */
  quantity: z.coerce.number().int().min(1).max(999).nullable().default(null),
  image_path: safeMediaPath.default(""),
  image_alt: z.string().trim().max(200).default(""),
  image_w: imageSize,
  image_h: imageSize,
  /** How to use: a YouTube or Facebook video for this step. */
  video_url: videoLink.default(""),
});
export type SectionItem = z.infer<typeof sectionItemSchema>;

export const compareSchema = z.object({
  columns: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        label: z.string().trim().max(80).default(""),
        highlight: z.boolean().default(false),
      }),
    )
    .max(MAX_COMPARE_COLUMNS)
    .default([]),
  rows: z
    .array(
      z.object({
        id: z.string().min(1).max(60),
        label: z.string().trim().max(120).default(""),
        /** One text per column, in the order of the columns. "yes" and "no" are drawn as signs. */
        cells: z.array(z.string().trim().max(200)).max(MAX_COMPARE_COLUMNS).default([]),
      }),
    )
    .max(60)
    .default([]),
});
export type CompareTable = z.infer<typeof compareSchema>;

export const SECTION_VARIANTS = ["auto", "table", "cards", "left", "right", "full", "numbers", "icons"] as const;
export type SectionVariant = (typeof SECTION_VARIANTS)[number];

export const layoutSectionSchema = z.object({
  id: z.string().min(1).max(60),
  type: z.enum(SECTION_TYPES),
  enabled: z.boolean().default(true),
  /** Heading. Blank shows none. Features and showcase have their own rich text heading instead. */
  title: z.string().trim().max(160).optional().default(""),
  /** Line under the heading. */
  subtitle: z.string().trim().max(240).optional().default(""),
  style: sectionStyleSchema.default(DEFAULT_SECTION_STYLE),
  /** Dhaka time. Outside this window the section is hidden. Ignored for the order form. */
  starts_at: dhakaDateTime,
  ends_at: dhakaDateTime,
  product_source: z.enum(PRODUCT_SOURCES).default("featured"),
  product_limit: z.coerce.number().int().min(1).max(12).default(4),
  product_ids: z.array(z.string().uuid()).max(12).default([]),
  /** Description under the heading; the text itself in a custom text section. */
  body_html: z
    .string()
    .max(4000)
    .optional()
    .default("")
    .transform((v) => sanitizeRichText(v, 4000)),
  image_path: safeMediaPath.optional().default(""),
  image_alt: z.string().trim().max(200).optional().default(""),
  /** Size of the picture in pixels, so the page keeps its place while it loads. */
  image_w: imageSize,
  image_h: imageSize,
  button_label: z.string().trim().max(60).optional().default(""),
  button_url: safeLink.optional().default(""),
  /** Rows, cards, steps or things in the box. */
  items: z.array(sectionItemSchema).max(MAX_ITEMS).default([]),
  compare: compareSchema.default({ columns: [], rows: [] }),
  /** Which of the section's own layouts is used, for example table or cards. */
  variant: z.enum(SECTION_VARIANTS).catch("auto").default("auto"),
  video_url: videoLink.default(""),
  text_styles: textStylesSchema,
});
export type LayoutSection = z.infer<typeof layoutSectionSchema>;

/**
 * A price shown only on this landing page, and charged at checkout only when valid (see migration 20261222000400).
 * Prices are whole paisa. `original_price` is the struck-through "was" price shown here and is display only.
 */
export const offerSchema = z.object({
  variant_id: z.string().uuid(),
  price: z.coerce.number().int().min(1).max(999_999_999),
  original_price: z.coerce.number().int().min(1).max(999_999_999).nullable().default(null),
  enabled: z.boolean().default(true),
  /** The owner confirmed a deep discount (see offer-guard.ts). */
  confirmed: z.boolean().default(false),
});
export type LandingOffer = z.infer<typeof offerSchema>;

export const BANNER_POSITIONS = ["top", "after_hero", "before_order"] as const;
export const bannerSchema = z
  .object({
    id: z.string().min(1).max(60),
    enabled: z.boolean().default(true),
    image_path: safeMediaPath.optional().default(""),
    image_w: imageSize,
    image_h: imageSize,
    /** Shown instead of the main picture on phones. */
    mobile_image_path: safeMediaPath.optional().default(""),
    mobile_w: imageSize,
    mobile_h: imageSize,
    alt: z.string().trim().max(200).optional().default(""),
    heading: z.string().trim().max(160).optional().default(""),
    description: z.string().trim().max(400).optional().default(""),
    button_label: z.string().trim().max(60).optional().default(""),
    bg_color: optionalHex,
    text_color: optionalHex,
    link_url: safeLink.optional().default(""),
    position: z.enum(BANNER_POSITIONS).default("after_hero"),
    device: z.enum(["all", "mobile", "desktop"]).default("all"),
    starts_at: dhakaDateTime,
    ends_at: dhakaDateTime,
    /** Optional countdown under this banner only; independent of the page-level countdown. */
    countdown_enabled: z.boolean().default(false),
    countdown_label: z.string().trim().max(80).optional().default(""),
    /** Dhaka time. Empty start: shows as soon as the banner is live. Empty end: counts down to the banner's own end. */
    countdown_starts_at: dhakaDateTime,
    countdown_ends_at: dhakaDateTime,
  })
  .refine((b) => Boolean(b.image_path || b.heading), "A banner needs a picture or a heading");
export type LandingBanner = z.infer<typeof bannerSchema>;

export const DEFAULT_THEME = {
  preset: "brand",
  bg_color: "#F7FAF8",
  card_bg_color: "#FFFFFF",
  text_color: "#112018",
  muted_color: "#52635A",
  cta_bg_color: "#FF7900",
  cta_text_color: "#1A1A1A",
  accent_color: "#006B43",
  secondary_color: null as string | null,
  border_color: null as string | null,
  price_color: null as string | null,
  radius: "auto" as const,
  shadow: "auto" as const,
  width: "normal" as const,
  spacing: "normal" as const,
  button_shape: "auto" as const,
  button_hover: "lift" as const,
};
/** `secondary_color`, `border_color` and `price_color`: empty follows the accent, a soft line and the shop's price red. */
export const themeSchema = z.object({
  preset: z.string().trim().max(40).optional().default("brand"),
  bg_color: hexColor.default(DEFAULT_THEME.bg_color),
  card_bg_color: hexColor.default(DEFAULT_THEME.card_bg_color),
  text_color: hexColor.default(DEFAULT_THEME.text_color),
  muted_color: hexColor.default(DEFAULT_THEME.muted_color),
  cta_bg_color: hexColor.default(DEFAULT_THEME.cta_bg_color),
  cta_text_color: hexColor.default(DEFAULT_THEME.cta_text_color),
  accent_color: hexColor.default(DEFAULT_THEME.accent_color),
  secondary_color: optionalHex,
  border_color: optionalHex,
  price_color: optionalHex,
  radius: z.enum(["auto", "none", "small", "large"]).catch("auto").default("auto"),
  shadow: z.enum(["auto", "none", "soft", "strong"]).catch("auto").default("auto"),
  width: z.enum(["narrow", "normal", "wide"]).catch("normal").default("normal"),
  spacing: z.enum(["compact", "normal", "relaxed"]).catch("normal").default("normal"),
  button_shape: z.enum(["auto", "square", "pill"]).catch("auto").default("auto"),
  button_hover: z.enum(["lift", "darken", "grow", "none"]).catch("lift").default("lift"),
});
export type LandingTheme = z.infer<typeof themeSchema>;

/**
 * A limited-time offer. Outside the window (Dhaka time) the landing prices, offer text and page countdown are off, here
 * and at checkout (`landing_campaign_open` in the database). Empty dates mean no limit.
 */
export const campaignSchema = z
  .object({
    name: z.string().trim().max(80).optional().default(""),
    starts_at: dhakaDateTime,
    ends_at: dhakaDateTime,
  })
  .refine((c) => !c.starts_at || !c.ends_at || c.starts_at < c.ends_at, "The campaign must end after it starts");

export const seoSchema = z.object({
  meta_description: z.string().trim().max(300).optional().default(""),
  /** Title and picture used when the link is shared. Empty uses the hero title and picture. */
  og_title: z.string().trim().max(120).optional().default(""),
  /** Empty uses the description for search engines. */
  og_description: z.string().trim().max(300).optional().default(""),
  og_image_path: safeMediaPath.optional().default(""),
  /** Off keeps the page out of search results, the right choice for a copy of a product page made for ads. */
  index: z.boolean().default(false),
  /** Which address search engines should treat as the original when the page may be indexed. */
  canonical: z.enum(["self", "product"]).default("self"),
});
export const DEFAULT_SEO: z.infer<typeof seoSchema> = {
  meta_description: "",
  og_title: "",
  og_description: "",
  og_image_path: "",
  index: false,
  canonical: "self",
};

const HERO_EXTRAS = {
  description_html: "",
  show_button: true,
  button_url: "#order",
  style: DEFAULT_SECTION_STYLE,
  text_styles: {},
};

const deliveryCharge = z.number().int().min(0).max(1_000_000, "A delivery charge can be ৳10,000 at most").nullable();

/** Delivery on this page. The database reads the same values from the published page (`quote_internal`). */
const deliverySchema = z.object({
  /** false: the shop's own charges apply. */
  custom: z.boolean().default(false),
  /** In paisa; 0 is free, null keeps the shop's charge for that area. */
  inside: deliveryCharge.default(null),
  outside: deliveryCharge.default(null),
  /** Shown where delivery costs nothing. Empty: nothing is shown. */
  free_text: z.string().trim().max(60).default("ফ্রি ডেলিভারি"),
  /** Optional line under the delivery choices. */
  note: z.string().trim().max(200).default(""),
});
export type LandingDelivery = z.infer<typeof deliverySchema>;
export const DEFAULT_DELIVERY: LandingDelivery = {
  custom: false,
  inside: null,
  outside: null,
  free_text: "ফ্রি ডেলিভারি",
  note: "",
};

/** The parts of the order form, in the order they can be put in. */
export const CHECKOUT_FIELDS = ["name", "phone", "email", "address", "area", "note"] as const;
export type CheckoutField = (typeof CHECKOUT_FIELDS)[number];
const checkoutText = (max: number, text: string) => z.string().trim().max(max).catch(text).default(text);
const checkoutPx = (min: number, max: number) =>
  z.coerce.number().int().min(min).max(max).nullable().catch(null).default(null);
const checkoutColor = hexColor.nullable().catch(null).default(null);
const checkoutDevice = z.object({
  padding: checkoutPx(0, 60),
  field_gap: checkoutPx(4, 60),
  /** 16 px and up: smaller boxes make phones zoom in when they are tapped. */
  input_size: checkoutPx(16, 28),
  input_height: checkoutPx(44, 80),
  label_size: checkoutPx(12, 28),
  heading_size: checkoutPx(14, 60),
  button_size: checkoutPx(14, 32),
  button_height: checkoutPx(44, 88),
  align: z.enum(["left", "center", "right"]).nullable().catch(null).default(null),
});
export type CheckoutDevice = z.infer<typeof checkoutDevice>;
/**
 * Look and wording of the order form on this page. It never changes what is charged or how an order is placed. A blank
 * text is not shown; name, phone, address and delivery area are always asked for, because an order needs them.
 */
export const checkoutSchema = z.object({
  heading: checkoutText(80, "চেকআউট"),
  description: checkoutText(400, ""),
  name_label: checkoutText(80, "আপনার নাম"),
  name_placeholder: checkoutText(120, "আপনার সম্পূর্ণ নাম লিখুন"),
  phone_label: checkoutText(80, "আপনার মোবাইল নম্বর"),
  phone_placeholder: checkoutText(120, "১১ ডিজিটের মোবাইল নম্বর লিখুন"),
  email_label: checkoutText(80, "ইমেইল (ঐচ্ছিক)"),
  email_placeholder: checkoutText(120, "you@example.com"),
  address_label: checkoutText(80, "আপনার ঠিকানা"),
  address_placeholder: checkoutText(160, "বাড়ি নম্বর, রাস্তা, মহল্লা, কাছাকাছি পরিচিত স্থান"),
  area_label: checkoutText(80, "ডেলিভারি এলাকা"),
  note_label: checkoutText(80, "ডেলিভারি নোট (ঐচ্ছিক)"),
  note_placeholder: checkoutText(120, "ডেলিভারি নিয়ে কোনো নির্দেশনা থাকলে লিখুন"),
  summary_title: checkoutText(80, "অর্ডার সারাংশ"),
  /** Help about delivery and payment, above the order button. */
  instructions: checkoutText(400, ""),
  /** The button that places the order. It always needs a text. */
  button_text: z
    .string()
    .trim()
    .min(1, "Write a text for the button that places the order")
    .max(60)
    .catch("অর্ডার নিশ্চিত করুন")
    .default("অর্ডার নিশ্চিত করুন"),
  button_total: z.boolean().catch(true).default(true),
  show_email: z.boolean().catch(false).default(false),
  show_note: z.boolean().catch(true).default(true),
  order: z
    .array(z.enum(CHECKOUT_FIELDS))
    .catch([...CHECKOUT_FIELDS])
    .default([...CHECKOUT_FIELDS])
    // Every field once, whatever was saved.
    .transform((list) => [...new Set([...list, ...CHECKOUT_FIELDS])]),
  /** Where the order summary stands on larger screens. */
  desktop_layout: z.enum(["stack", "side"]).catch("stack").default("stack"),
  font: z.enum(TYPO_FONT_IDS).nullable().catch(null).default(null),
  form_bg: checkoutColor,
  text_color: checkoutColor,
  input_bg: checkoutColor,
  input_text: checkoutColor,
  input_border: checkoutColor,
  border_width: checkoutPx(0, 4),
  radius: checkoutPx(0, 32),
  button_bg: checkoutColor,
  button_color: checkoutColor,
  button_radius: checkoutPx(0, 44),
  mobile: checkoutDevice.default(checkoutDevice.parse({})),
  desktop: checkoutDevice.default(checkoutDevice.parse({})),
});
export type LandingCheckout = z.infer<typeof checkoutSchema>;
export const DEFAULT_CHECKOUT: LandingCheckout = checkoutSchema.parse({});

/** The order bar at the bottom of a phone screen, and the round WhatsApp button. */
export const barSchema = z.object({
  show_name: z.boolean().default(true),
  show_price: z.boolean().default(true),
  show_whatsapp: z.boolean().default(true),
  /** Uses the WhatsApp number of the hero; without one there is no button. */
  whatsapp_float: z.enum(["off", "left", "right"]).default("off"),
});
export const DEFAULT_BAR: z.infer<typeof barSchema> = barSchema.parse({});

export const landingConfigSchema = z.object({
  /**
   * true: a blank text is not shown. Pages saved before this rule showed a standard wording for some blanks;
   * `fillStandardTexts` writes that wording out once, so nothing disappears by itself and all of it can be removed.
   */
  blank_hides: z.boolean().default(false),
  header: z
    .object({
      show_topper: z.boolean().default(true),
      topper_message: z.string().trim().max(220).optional().default(""),
      topper_bg: hexColor.optional().default("#006B43"),
      topper_text: hexColor.optional().default("#FFFFFF"),
      show_logo: z.boolean().default(true),
      show_call_button: z.boolean().default(true),
      call_phone: z.string().trim().max(30).optional().default(""),
    })
    .default({
      show_topper: true,
      topper_message: "",
      topper_bg: "#006B43",
      topper_text: "#FFFFFF",
      show_logo: true,
      show_call_button: true,
      call_phone: "",
    }),
  hero: z
    .object({
      enabled: z.boolean().default(true),
      badge_text: z.string().trim().max(80).optional().default(""),
      title_html: z
        .string()
        .max(2000)
        .optional()
        .default("")
        .transform((v) => sanitizeRichText(v, 2000)),
      subtitle_html: z
        .string()
        .max(3000)
        .optional()
        .default("")
        .transform((v) => sanitizeRichText(v, 3000)),
      description_html: z
        .string()
        .max(4000)
        .optional()
        .default("")
        .transform((v) => sanitizeRichText(v, 4000)),
      /** The order button in the hero. Its text is the page's `cta_label`, which the order form uses too. */
      show_button: z.boolean().default(true),
      button_url: safeLink.optional().default("#order"),
      style: sectionStyleSchema.default(DEFAULT_SECTION_STYLE),
      text_styles: textStylesSchema,
      whatsapp_phone: z.string().trim().max(30).optional().default(""),
      whatsapp_label: z.string().trim().max(50).optional().default("WhatsApp Order"),
      video_autoplay_muted: z.boolean().default(true),
      video_loop: z.boolean().default(true),
    })
    .default({
      enabled: true,
      badge_text: "",
      title_html: "",
      subtitle_html: "",
      ...HERO_EXTRAS,
      whatsapp_phone: "",
      whatsapp_label: "WhatsApp Order",
      video_autoplay_muted: true,
      video_loop: true,
    }),
  countdown: z
    .object({
      enabled: z.boolean().default(false),
      mode: z.enum(["fixed", "evergreen"]).default("fixed"),
      evergreen_hours: z.coerce.number().int().min(1).max(72).default(12),
      label: z.string().trim().max(80).optional().default("অফার শেষ হতে বাকি"),
    })
    .default({
      enabled: false,
      mode: "fixed",
      evergreen_hours: 12,
      label: "অফার শেষ হতে বাকি",
    }),
  features: z
    .object({
      title_html: z
        .string()
        .max(1500)
        .optional()
        .default("")
        .transform((v) => sanitizeRichText(v, 1500)),
      items: z.array(landingFeatureSchema).max(20).default([]),
    })
    .default({
      title_html: "",
      items: [],
    }),
  showcase: z
    .object({
      title_html: z
        .string()
        .max(1500)
        .optional()
        .default("")
        .transform((v) => sanitizeRichText(v, 1500)),
      images: z.array(showcaseImageSchema).max(20).default([]),
      /** Tapping a picture opens it large. */
      zoom: z.boolean().default(true),
    })
    .default({
      title_html: "",
      images: [],
      zoom: true,
    }),
  trust: z
    .object({
      enabled: z.boolean().default(true),
      items: z.array(trustItemSchema).max(6).default([]),
    })
    .default({
      enabled: true,
      items: [],
    }),
  pricing: z
    .object({
      mode: z.enum(["regular", "pax"]).default("regular"),
      section_title: z.string().trim().max(120).optional().default("প্যাকেজ নির্বাচন করুন"),
      tiers: z.array(pricingTierSchema).max(MAX_PACKS).default([]),
    })
    .default({
      mode: "regular",
      section_title: "প্যাকেজ নির্বাচন করুন",
      tiers: [],
    }),
  delivery: deliverySchema.default(DEFAULT_DELIVERY),
  theme: themeSchema.default(DEFAULT_THEME),
  footer: z
    .object({
      show: z.boolean().default(true),
      custom_text: z.string().trim().max(400).optional().default(""),
      show_policy_links: z.boolean().default(true),
    })
    .default({
      show: true,
      custom_text: "",
      show_policy_links: true,
    }),
  sections: z
    .object({
      show_trust: z.boolean().default(true),
      show_features: z.boolean().default(true),
      show_media: z.boolean().default(true),
      show_showcase: z.boolean().default(true),
      show_description: z.boolean().default(true),
      show_reviews: z.boolean().default(true),
      show_faq: z.boolean().default(true),
      show_sticky_bar: z.boolean().default(true),
      show_stock_urgency: z.boolean().default(false),
      urgency_text: z.string().trim().max(160).optional().default(""),
      /** Optional line shown under the price on the order form. Empty hides it. */
      price_note: z.string().trim().max(200).optional().default(""),
      /** Show the delivery-time line in the order summary (text is set in admin Settings). */
      show_delivery_time: z.boolean().default(true),
    })
    .default({
      show_trust: true,
      show_features: true,
      show_media: true,
      show_showcase: true,
      show_description: true,
      show_reviews: true,
      show_faq: true,
      show_sticky_bar: true,
      show_stock_urgency: false,
      urgency_text: "",
      price_note: "",
      show_delivery_time: true,
    }),
  seo: seoSchema.default(DEFAULT_SEO),
  campaign: campaignSchema.default({ name: "", starts_at: "", ends_at: "" }),
  reviews: z.object({ items: z.array(landingReviewSchema).max(30).default([]) }).default({ items: [] }),
  /** Style per element key (see TYPO_ELEMENTS). Unknown keys are dropped. */
  typography: z.record(z.string(), elementStyleSchema).default({}),
  /** This page's own wording of the texts in LANDING_TEXTS (texts.ts). Only what differs from the standard is here. */
  texts: z.record(z.string(), z.string().trim().max(MAX_LANDING_TEXT)).default({}),
  /** Order of the page sections. Empty means the standard order. */
  layout: z.object({ sections: z.array(layoutSectionSchema).max(MAX_SECTIONS).default([]) }).default({ sections: [] }),
  banners: z.object({ items: z.array(bannerSchema).max(10).default([]) }).default({ items: [] }),
  offers: z.object({ items: z.array(offerSchema).max(30).default([]) }).default({ items: [] }),
  checkout: checkoutSchema.default(DEFAULT_CHECKOUT),
  bar: barSchema.default(DEFAULT_BAR),
  /** Text shown on this landing page instead of the product's own. Orders still record the real product. */
  overrides: z
    .object({
      product_name: z.string().trim().max(160).optional().default(""),
      short_description: z.string().trim().max(4000).optional().default(""),
    })
    .default({ product_name: "", short_description: "" }),
});

export type LandingConfig = z.infer<typeof landingConfigSchema>;
export type LandingFeature = z.infer<typeof landingFeatureSchema>;
export type ShowcaseImage = z.infer<typeof showcaseImageSchema>;
export type TrustItem = z.infer<typeof trustItemSchema>;
export type PricingTier = z.infer<typeof pricingTierSchema>;

/** Starting badges of a new landing page. Only what is true for every order; the owner can add their own promises. */
export const DEFAULT_TRUST_ITEMS: TrustItem[] = [
  { icon: "truck", title: "Home delivery across Bangladesh", subtitle: "By courier, to your door" },
  { icon: "shield", title: "Cash on delivery", subtitle: "Pay when the parcel arrives" },
  { icon: "undo", title: "Returns and exchange", subtitle: "See our return policy" },
];

export function defaultLandingConfig(): LandingConfig {
  return {
    blank_hides: false,
    header: {
      show_topper: true,
      topper_message: "",
      topper_bg: "#006B43",
      topper_text: "#FFFFFF",
      show_logo: true,
      show_call_button: true,
      call_phone: "",
    },
    hero: {
      enabled: true,
      badge_text: "",
      title_html: "",
      subtitle_html: "",
      ...HERO_EXTRAS,
      whatsapp_phone: "",
      whatsapp_label: "WhatsApp Order",
      video_autoplay_muted: true,
      video_loop: true,
    },
    countdown: {
      enabled: false,
      mode: "fixed",
      evergreen_hours: 12,
      label: "অফার শেষ হতে বাকি",
    },
    features: {
      title_html: "কেন এই পণ্যটি নিবেন?",
      items: [],
    },
    showcase: {
      title_html: "পণ্যের ছবি ও বিস্তারিত দেখুন",
      images: [],
      zoom: true,
    },
    trust: {
      enabled: true,
      items: DEFAULT_TRUST_ITEMS,
    },
    pricing: {
      mode: "regular",
      section_title: "প্যাকেজ নির্বাচন করুন",
      tiers: [],
    },
    delivery: { ...DEFAULT_DELIVERY },
    theme: { ...DEFAULT_THEME },
    footer: {
      show: true,
      custom_text: "",
      show_policy_links: true,
    },
    sections: {
      show_trust: true,
      show_features: true,
      show_media: true,
      show_showcase: true,
      show_description: true,
      show_reviews: true,
      show_faq: true,
      show_sticky_bar: true,
      show_stock_urgency: false,
      urgency_text: "",
      price_note: "",
      show_delivery_time: true,
    },
    seo: { ...DEFAULT_SEO },
    campaign: { name: "", starts_at: "", ends_at: "" },
    reviews: { items: [] },
    typography: {},
    texts: {},
    layout: { sections: [] },
    banners: { items: [] },
    offers: { items: [] },
    checkout: structuredClone(DEFAULT_CHECKOUT),
    bar: { ...DEFAULT_BAR },
    overrides: { product_name: "", short_description: "" },
  };
}

/** Safely parses a raw JSON config from Postgres, falling back cleanly for legacy rows. */
export function normalizeLandingConfig(
  raw: unknown,
  legacy?: {
    benefits?: string[] | null;
    offer_ends_at?: string | null;
    show_reviews?: boolean;
  },
): LandingConfig {
  const base = defaultLandingConfig();
  if (!raw || typeof raw !== "object") {
    return {
      ...base,
      countdown: {
        ...base.countdown,
        enabled: Boolean(legacy?.offer_ends_at),
      },
      features: {
        ...base.features,
        items: (legacy?.benefits ?? []).map((b, i) => ({
          id: `feat-${i + 1}`,
          icon: "check" as const,
          title: b,
          description: "",
        })),
      },
      sections: {
        ...base.sections,
        show_reviews: legacy?.show_reviews ?? true,
      },
    };
  }
  const obj = raw as Record<string, unknown>;
  const merged = {
    blank_hides: obj.blank_hides === true,
    header: { ...base.header, ...(isObj(obj.header) ? obj.header : {}) },
    hero: { ...base.hero, ...(isObj(obj.hero) ? obj.hero : {}) },
    countdown: {
      ...base.countdown,
      ...(isObj(obj.countdown) ? obj.countdown : {}),
    },
    features: {
      ...base.features,
      ...(isObj(obj.features) ? obj.features : {}),
    },
    showcase: {
      ...base.showcase,
      ...(isObj(obj.showcase) ? obj.showcase : {}),
    },
    trust: {
      ...base.trust,
      ...(isObj(obj.trust) ? obj.trust : {}),
    },
    pricing: {
      ...base.pricing,
      ...(isObj(obj.pricing) ? obj.pricing : {}),
    },
    delivery: cleanDelivery(obj.delivery),
    theme: {
      ...base.theme,
      ...(isObj(obj.theme) ? obj.theme : {}),
    },
    footer: {
      ...base.footer,
      ...(isObj(obj.footer) ? obj.footer : {}),
    },
    sections: {
      ...base.sections,
      ...(isObj(obj.sections) ? obj.sections : {}),
    },
    seo: {
      ...base.seo,
      ...(isObj(obj.seo) ? obj.seo : {}),
    },
    campaign: cleanCampaign(obj.campaign),
    reviews: {
      ...base.reviews,
      ...(isObj(obj.reviews) ? obj.reviews : {}),
    },
    // One bad entry is dropped on its own; it never resets the rest of the page's settings.
    typography: cleanTypography(obj.typography),
    texts: cleanTexts(obj.texts),
    layout: { sections: cleanList(isObj(obj.layout) ? obj.layout.sections : null, layoutSectionSchema, MAX_SECTIONS) },
    banners: { items: cleanList(isObj(obj.banners) ? obj.banners.items : null, bannerSchema, 10) },
    offers: { items: cleanList(isObj(obj.offers) ? obj.offers.items : null, offerSchema, 30) },
    checkout: checkoutSchema.safeParse(isObj(obj.checkout) ? obj.checkout : {}).data ?? base.checkout,
    bar: barSchema.safeParse(isObj(obj.bar) ? obj.bar : {}).data ?? base.bar,
    overrides: { ...base.overrides, ...(isObj(obj.overrides) ? obj.overrides : {}) },
  };
  const parsed = landingConfigSchema.safeParse(merged);
  if (!parsed.success) return base;
  const out = parsed.data;
  if (!out.blank_hides && !out.trust.items.length) out.trust.items = DEFAULT_TRUST_ITEMS;
  if (!out.features.items.length && legacy?.benefits?.length && !isObj(obj.features)) {
    out.features.items = legacy.benefits.map((b, i) => ({
      id: `feat-${i + 1}`,
      icon: "check",
      title: b,
      description: "",
    }));
  }
  if (!isObj(obj.countdown) && legacy?.offer_ends_at) {
    out.countdown.enabled = true;
  }
  return out;
}

function cleanList<T>(raw: unknown, schema: z.ZodType<T>, max: number): T[] {
  if (!Array.isArray(raw)) return [];
  const out: T[] = [];
  for (const item of raw.slice(0, max)) {
    const r = schema.safeParse(item);
    if (r.success) out.push(r.data);
  }
  return out;
}

/**
 * A campaign that can't be read is treated as ended, never as open-ended: checkout refuses the landing price for it too.
 */
function cleanCampaign(raw: unknown): LandingConfig["campaign"] {
  if (!isObj(raw)) return { name: "", starts_at: "", ends_at: "" };
  const r = campaignSchema.safeParse(raw);
  return r.success ? r.data : { name: "", starts_at: "", ends_at: "2000-01-01T00:00" };
}

/** An unreadable charge falls back to the shop's own, which is also what checkout does with it. */
function cleanDelivery(raw: unknown): LandingDelivery {
  const r = deliverySchema.safeParse({ ...DEFAULT_DELIVERY, ...(isObj(raw) ? raw : {}) });
  return r.success ? r.data : { ...DEFAULT_DELIVERY };
}

function cleanTypography(raw: unknown): Record<string, ElementStyle> {
  if (!isObj(raw)) return {};
  const out: Record<string, ElementStyle> = {};
  for (const [k, v] of Object.entries(raw)) {
    if (!/^[a-z_]{2,30}$/.test(k)) continue;
    const r = elementStyleSchema.safeParse(v);
    if (r.success) out[k] = r.data;
  }
  return out;
}

function isObj(v: unknown): v is Record<string, unknown> {
  return Boolean(v && typeof v === "object" && !Array.isArray(v));
}

/** Returns `#1A1A1A` or `#FFFFFF` by comparing actual WCAG contrast ratios against a hex background color. */
export function readableTextColor(bgHex: string): "#1A1A1A" | "#FFFFFF" {
  const m = /^#([0-9a-fA-F]{2})([0-9a-fA-F]{2})([0-9a-fA-F]{2})$/.exec(bgHex.trim());
  if (!m) return "#FFFFFF";
  const [r, g, b] = [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  const bgL = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
  const whiteContrast = (1 + 0.05) / (bgL + 0.05);
  const darkL = 0.0103; // relative luminance of #1A1A1A
  const darkContrast = (bgL + 0.05) / (darkL + 0.05);
  return darkContrast >= whiteContrast ? "#1A1A1A" : "#FFFFFF";
}

/** Turns a Bangladesh or international phone number into a safe `wa.me` link. */
export function whatsappUrl(phone: string | null | undefined, message?: string): string | null {
  if (!phone) return null;
  let digits = phone.replace(/[^\d]/g, "");
  if (!digits || digits.length < 7) return null;
  if (digits.startsWith("01") && digits.length === 11) digits = `88${digits}`;
  else if (digits.startsWith("00")) digits = digits.slice(2);
  const base = `https://wa.me/${digits}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}

/** Extracts a YouTube video ID from watch, youtu.be, shorts, or embed URLs. */
export function extractYouTubeId(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const host = u.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "youtu.be") {
      const id = u.pathname.split("/").filter(Boolean)[0];
      return id && /^[A-Za-z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
      const v = u.searchParams.get("v");
      if (v && /^[A-Za-z0-9_-]{6,20}$/.test(v)) return v;
      const parts = u.pathname.split("/").filter(Boolean);
      const markerIdx = parts.findIndex((p) => p === "embed" || p === "shorts" || p === "live");
      if (markerIdx !== -1 && parts[markerIdx + 1] && /^[A-Za-z0-9_-]{6,20}$/.test(parts[markerIdx + 1]!)) {
        return parts[markerIdx + 1]!;
      }
    }
  } catch {}
  return null;
}

/** Embeds a YouTube or Facebook video URL safely, with optional autoplay muted loop for YouTube. */
export function buildVideoEmbedUrl(
  url: string | null | undefined,
  opts?: { autoplayMuted?: boolean; loop?: boolean },
): string | null {
  if (!url) return null;
  const ytId = extractYouTubeId(url);
  if (ytId) {
    const params = new URLSearchParams({ rel: "0", playsinline: "1", modestbranding: "1" });
    if (opts?.autoplayMuted) {
      params.set("autoplay", "1");
      params.set("mute", "1");
    }
    if (opts?.loop) {
      params.set("loop", "1");
      params.set("playlist", ytId);
    }
    return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(ytId)}?${params.toString()}`;
  }
  try {
    const u = new URL(url);
    if (u.hostname.endsWith("facebook.com")) {
      return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`;
    }
  } catch {}
  return null;
}
