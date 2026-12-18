import type { CSSProperties } from "react";

/** Display settings the owner can set per product text. Stored in products.text_style (jsonb). */
export type TextStyle = {
  text?: string;
  size?: number;
  color?: string;
  bg?: string;
  align?: "left" | "center" | "right";
  bold?: boolean;
  hidden?: boolean;
};

export const STYLE_KEYS = [
  "name",
  "price",
  "package_heading",
  "order_button",
  "cart_button",
  "whatsapp_label",
  "messenger_label",
  "details_tab",
  "description",
] as const;
export type StyleKey = (typeof STYLE_KEYS)[number];
export type TextStyles = Partial<Record<StyleKey, TextStyle>>;

export type StyleMeta = {
  title: string;
  description: string;
  sample: string;
  defaultText?: string;
  allowText: boolean;
  allowBg: boolean;
  allowAlign: boolean;
  maxTextLength: number;
  multiline?: boolean;
};

export const STYLE_META: Record<StyleKey, StyleMeta> = {
  name: {
    title: "Product name",
    description: "Main heading shown next to the product image (desktop) or above it (mobile).",
    sample: "প্রিমিয়াম পণ্য — ১ পিস",
    allowText: true,
    allowBg: true,
    allowAlign: true,
    maxTextLength: 200,
  },
  price: {
    title: "Price display",
    description: "Style the price shown on the product page. The amount always comes from your variant/package price.",
    sample: "৳ 1,290",
    allowText: false,
    allowBg: true,
    allowAlign: true,
    maxTextLength: 0,
  },
  package_heading: {
    title: "Package selector heading",
    description: "Heading above the package options for package-based and quantity-based products.",
    sample: "প্যাকেজ নির্বাচন করুন *",
    defaultText: "প্যাকেজ নির্বাচন করুন *",
    allowText: true,
    allowBg: true,
    allowAlign: true,
    maxTextLength: 120,
  },
  order_button: {
    title: "Order button",
    description: "Primary buy-now button text and appearance.",
    sample: "অর্ডার করুন",
    defaultText: "অর্ডার করুন",
    allowText: true,
    allowBg: true,
    allowAlign: true,
    maxTextLength: 60,
  },
  cart_button: {
    title: "Add to cart button",
    description: "Secondary add-to-cart button text and appearance.",
    sample: "কার্টে যোগ করুন",
    defaultText: "কার্টে যোগ করুন",
    allowText: true,
    allowBg: true,
    allowAlign: true,
    maxTextLength: 60,
  },
  whatsapp_label: {
    title: "WhatsApp button",
    description: "Label before your WhatsApp number on single-price products.",
    sample: "WhatsApp Message: 01XXXXXXXXX",
    defaultText: "WhatsApp Message",
    allowText: true,
    allowBg: false,
    allowAlign: false,
    maxTextLength: 60,
  },
  messenger_label: {
    title: "Messenger button",
    description: "Label for the Messenger button on single-price products.",
    sample: "মেসেজ করতে ক্লিক করুন",
    defaultText: "মেসেজ করতে ক্লিক করুন",
    allowText: true,
    allowBg: false,
    allowAlign: false,
    maxTextLength: 60,
  },
  details_tab: {
    title: "Details tab title",
    description: "Tab heading above the product description.",
    sample: "পণ্যের বিস্তারিত",
    defaultText: "পণ্যের বিস্তারিত",
    allowText: true,
    allowBg: false,
    allowAlign: false,
    maxTextLength: 60,
  },
  description: {
    title: "Product description",
    description: "Text block inside the details tab (one bullet per line).",
    sample: "১০০% অরিজিনাল কোয়ালিটি ও দ্রুত ডেলিভারি।",
    allowText: true,
    allowBg: true,
    allowAlign: true,
    maxTextLength: 20000,
    multiline: true,
  },
};

export const STYLE_LABELS: Record<StyleKey, { title: string; sample: string }> = Object.fromEntries(
  STYLE_KEYS.map((k) => [k, { title: STYLE_META[k].title, sample: STYLE_META[k].sample }]),
) as Record<StyleKey, { title: string; sample: string }>;

export const SIZE_MIN = 12;
export const SIZE_MAX = 48;

/** Keeps only known keys with safe values, so nothing odd from the database or the form reaches the page. */
export function cleanStyles(raw: unknown): TextStyles {
  const out: TextStyles = {};
  if (!raw || typeof raw !== "object") return out;
  for (const key of STYLE_KEYS) {
    const r = (raw as Record<string, unknown>)[key];
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    const meta = STYLE_META[key];
    const s: TextStyle = {};
    if (meta.allowText && typeof o.text === "string") {
      const trimmed = o.text.trim().slice(0, meta.maxTextLength);
      if (trimmed) s.text = trimmed;
    }
    if (typeof o.size === "number" && Number.isFinite(o.size))
      s.size = Math.min(SIZE_MAX, Math.max(SIZE_MIN, Math.round(o.size)));
    if (typeof o.color === "string" && /^#[0-9a-fA-F]{6}$/.test(o.color)) s.color = o.color;
    if (meta.allowBg && typeof o.bg === "string" && /^#[0-9a-fA-F]{6}$/.test(o.bg)) s.bg = o.bg;
    if (meta.allowAlign && (o.align === "left" || o.align === "center" || o.align === "right")) s.align = o.align;
    if (typeof o.bold === "boolean") s.bold = o.bold;
    if (o.hidden === true) s.hidden = true;
    if (Object.keys(s).length) out[key] = s;
  }
  return out;
}

export function styleCss(s?: TextStyle): CSSProperties | undefined {
  if (!s) return undefined;
  return {
    ...(s.size ? { fontSize: `${s.size}px`, lineHeight: 1.4 } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(s.bg ? { backgroundColor: s.bg, padding: "0.25rem 0.6rem", borderRadius: "0.5rem" } : {}),
    ...(s.align ? { textAlign: s.align } : {}),
    ...(s.bold === undefined ? {} : { fontWeight: s.bold ? 700 : 400 }),
  };
}

/** Button-safe inline style (avoids overriding button padding/radius). */
export function buttonStyleCss(s?: TextStyle): CSSProperties | undefined {
  if (!s) return undefined;
  return {
    ...(s.size ? { fontSize: `${s.size}px`, lineHeight: 1.3 } : {}),
    ...(s.color ? { color: s.color } : {}),
    ...(s.bg ? { backgroundColor: s.bg } : {}),
    ...(s.align
      ? { justifyContent: s.align === "left" ? "flex-start" : s.align === "right" ? "flex-end" : "center" }
      : {}),
    ...(s.bold === undefined ? {} : { fontWeight: s.bold ? 700 : 400 }),
  };
}
