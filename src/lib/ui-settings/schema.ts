import { z } from "zod";

/**
 * Storefront display settings the owner edits in admin Settings (one `settings` row, key "storefront.ui").
 * Display text and colours only: prices, totals, delivery fees, stock and the 24-hour order limit
 * are decided in the database and server code, never here.
 */
export const UI_SETTINGS_KEY = "storefront.ui";
export const UI_CACHE_TAG = "settings:ui";

export const BUTTON_KEYS = ["order", "cart", "whatsapp", "messenger", "call"] as const;
export type ButtonKey = (typeof BUTTON_KEYS)[number];

export const BUTTON_META: Record<ButtonKey, { label: string; sample: string; bg: string; fg: string }> = {
  order: { label: "অর্ডার করুন", sample: "অর্ডার করুন", bg: "#FF7900", fg: "#1A1A1A" },
  cart: { label: "কার্টে যোগ করুন", sample: "কার্টে যোগ করুন", bg: "#FFFFFF", fg: "#006B43" },
  whatsapp: { label: "WhatsApp", sample: "WhatsApp Message", bg: "#1B8A3B", fg: "#FFFFFF" },
  messenger: { label: "Messenger", sample: "মেসেজ করতে ক্লিক করুন", bg: "#006AFF", fg: "#FFFFFF" },
  call: { label: "কল করুন", sample: "কল করুন", bg: "#006B43", fg: "#FFFFFF" },
};

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #006B43");
/** null means "keep the built-in look". */
const colorPair = z.object({ bg: hex, fg: hex }).nullable();
const line = (max: number) => z.string().trim().max(max);

export const uiSettingsSchema = z.object({
  buttons: z.object({
    order: colorPair,
    cart: colorPair,
    whatsapp: colorPair,
    messenger: colorPair,
    call: colorPair,
    callLabel: line(40),
  }),
  /** Optional "delivery time" line (checkout summary, landing page order form). */
  delivery: z.object({ enabled: z.boolean() }),
  texts: z.object({
    /** Shown instead of placing a second order within 24 hours from one device. */
    deviceBlocked: line(300),
    /** {min} and {max} are the delivery days of the chosen area. */
    deliveryTime: line(160),
    thanksHeading: line(160),
    /** {number} order number, {phone} customer phone. */
    confirmMessage: line(400),
    /** {status} is the live order status. */
    statusLine: line(160),
    /** {min} and {max} are the delivery days saved on the order. */
    estimatedDelivery: line(200),
  }),
  ticker: z.object({
    /** Blank keeps the text from admin Content (or the built-in welcome line). */
    text: line(400),
    color: hex.nullable(),
    bg: hex.nullable(),
    sizeDesktop: z.number().int().min(11).max(28),
    sizeMobile: z.number().int().min(10).max(24),
    bold: z.boolean(),
    align: z.enum(["left", "center", "right"]),
    scroll: z.boolean(),
    /** Seconds for one full scroll. */
    speed: z.number().int().min(10).max(180),
    showHotline: z.boolean(),
    hidden: z.boolean(),
  }),
});
export type UiSettings = z.infer<typeof uiSettingsSchema>;

export const defaultUiSettings: UiSettings = {
  buttons: { order: null, cart: null, whatsapp: null, messenger: null, call: null, callLabel: "কল করুন" },
  delivery: { enabled: true },
  texts: {
    deviceBlocked: "এই ডিভাইস থেকে ২৪ ঘণ্টায় একটি অর্ডার নেওয়া হয়। আরও পণ্য চাইলে আমাদের ফোন বা WhatsApp-এ জানান।",
    deliveryTime: "ডেলিভারি সময়: {min}–{max} দিন",
    thanksHeading: "ধন্যবাদ, আপনার অর্ডার গ্রহণ করা হয়েছে!",
    confirmMessage: "অর্ডার নম্বর {number}। অর্ডার নিশ্চিত করতে আমরা শীঘ্রই {phone} নম্বরে ফোন করব।",
    statusLine: "বর্তমান অবস্থা: {status}।",
    estimatedDelivery: "আনুমানিক ডেলিভারি {min}–{max} দিনের মধ্যে",
  },
  ticker: {
    text: "",
    color: null,
    bg: null,
    sizeDesktop: 16,
    sizeMobile: 14,
    bold: true,
    align: "center",
    scroll: true,
    speed: 40,
    showHotline: true,
    hidden: false,
  },
};

/** Merges a stored row over the defaults; anything invalid falls back to the defaults. */
export function mergeUiSettings(stored: unknown): UiSettings {
  const s = (stored && typeof stored === "object" ? stored : {}) as Partial<UiSettings>;
  const merged = {
    buttons: { ...defaultUiSettings.buttons, ...s.buttons },
    delivery: { ...defaultUiSettings.delivery, ...s.delivery },
    texts: { ...defaultUiSettings.texts, ...s.texts },
    ticker: { ...defaultUiSettings.ticker, ...s.ticker },
  };
  const parsed = uiSettingsSchema.safeParse(merged);
  if (parsed.success) {
    // A blank text box means "use the default wording".
    const t = parsed.data.texts;
    // A blank delivery time hides the line; every other blank text uses the default wording.
    for (const k of Object.keys(t) as (keyof typeof t)[])
      if (!t[k] && k !== "deliveryTime") t[k] = defaultUiSettings.texts[k];
    if (!parsed.data.buttons.callLabel) parsed.data.buttons.callLabel = defaultUiSettings.buttons.callLabel;
    return parsed.data;
  }
  return defaultUiSettings;
}

/** Replaces {name} placeholders with the given values; unknown placeholders stay as written. */
export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Inline style for a button whose colours the owner set; empty when the built-in look is kept. */
export function buttonColors(pair: { bg: string; fg: string } | null | undefined) {
  return pair ? { backgroundColor: pair.bg, backgroundImage: "none", color: pair.fg, borderColor: pair.bg } : undefined;
}
