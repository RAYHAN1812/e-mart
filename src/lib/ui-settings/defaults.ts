/** Light, zod-free pieces of the storefront UI settings, safe to import from client components. */
import type { GridLook, UiSettings } from "./schema";

export type { GridLook, UiSettings };

export const UI_SETTINGS_KEY = "storefront.ui";
export const UI_CACHE_TAG = "settings:ui";

/** Footer texts are drawn slightly see-through, so their colour needs more contrast than the usual 4.5. */
export const FOOTER_CONTRAST = 6;

export const BUTTON_KEYS = ["order", "cart", "whatsapp", "messenger", "call"] as const;
export type ButtonKey = (typeof BUTTON_KEYS)[number];

export const BUTTON_META: Record<ButtonKey, { label: string; sample: string; bg: string; fg: string }> = {
  order: { label: "অর্ডার করুন", sample: "অর্ডার করুন", bg: "#FF7900", fg: "#1A1A1A" },
  cart: { label: "কার্টে যোগ করুন", sample: "কার্টে যোগ করুন", bg: "#FFFFFF", fg: "#006B43" },
  whatsapp: { label: "WhatsApp", sample: "WhatsApp Message", bg: "#1B883A", fg: "#FFFFFF" },
  messenger: { label: "Messenger", sample: "মেসেজ করতে ক্লিক করুন", bg: "#006AFF", fg: "#FFFFFF" },
  call: { label: "কল করুন", sample: "কল করুন", bg: "#006B43", fg: "#FFFFFF" },
};

type BrandColors = { primary: string; primaryForeground: string; accent: string; accentForeground: string };

/** What a button looks like while no colours are chosen for it. Three of them follow the shop's own brand colours. */
export function defaultButton(key: ButtonKey, brand: BrandColors): { bg: string; fg: string } {
  if (key === "order") return { bg: brand.accent, fg: brand.accentForeground };
  if (key === "cart") return { bg: "#FFFFFF", fg: brand.primary };
  if (key === "call") return { bg: brand.primary, fg: brand.primaryForeground };
  return { bg: BUTTON_META[key].bg, fg: BUTTON_META[key].fg };
}

/** Starting values for the Product Card & Grid form: they match today's built-in card. */
export const defaultGridLook: GridLook = {
  cols: { desktop: 4, tablet: 3, mobile: 2 },
  gap: { x: 12, y: 12, mobile: 8 },
  title: {
    family: "default",
    sizeDesktop: 14,
    sizeMobile: 14,
    weight: 400,
    color: null,
    lineHeight: 138,
    align: "left",
  },
  price: {
    regular: { size: 18, sizeMobile: 18, weight: 700, color: null },
    sale: { size: 18, sizeMobile: 18, weight: 700, color: null },
    original: { size: 14, sizeMobile: 14, weight: 400, color: null },
    align: "left",
  },
  image: { ratio: "1/1", fit: "contain", padding: 4, radius: 6 },
  discount: { show: true, bg: null, fg: null },
  pages: "products",
  button: {
    bg: null,
    fg: null,
    radius: 6,
    sizeDesktop: 14,
    sizeMobile: 13,
    weight: 600,
    heightDesktop: 40,
    heightMobile: 40,
    padX: 8,
    padY: 0,
  },
  card: { bg: null, border: null, borderWidth: 1, radius: 8, shadow: "soft", transition: 200, padding: 12 },
};

/** Starting values for the size and shape of the product page buttons: what the shop uses while none is chosen. */
export const defaultButtonShape: NonNullable<UiSettings["buttons"]["shape"]> = {
  sizeDesktop: 16,
  sizeMobile: 14,
  weight: 600,
  radius: 16,
  height: 48,
  padX: 20,
};

export const defaultUiSettings: UiSettings = {
  grid: null,
  header: {
    bg: null,
    color: null,
    navBg: null,
    navColor: null,
    logoDesktop: 100,
    logoMobile: 100,
    heightDesktop: 0,
    heightMobile: 0,
    layout: "left",
    navAlign: "left",
    sticky: true,
    hidden: false,
    search: true,
    nav: true,
    categories: true,
    links: null,
    bottomMenu: true,
  },
  footer: {
    bg: null,
    color: null,
    hidden: false,
    quickHeading: "Quick Links",
    quickLinks: [
      { label: "Home", url: "/" },
      { label: "Products", url: "/products" },
      { label: "Cart", url: "/cart" },
      { label: "Track Order", url: "/track-order" },
      { label: "Terms & Conditions", url: "/terms" },
    ],
    helpHeading: "Help",
    helpLinks: [
      { label: "Contact us", url: "/contact" },
      { label: "Delivery", url: "/shipping-policy" },
      { label: "Returns and refunds", url: "/return-refund-policy" },
      { label: "Privacy", url: "/privacy-policy" },
      { label: "Questions and answers", url: "/faq" },
    ],
    categoriesHeading: "Categories",
    categories: true,
    contactHeading: "Contact",
    contact: true,
    social: true,
    priceNote: "All prices in Bangladeshi taka (৳)",
    copyright: "",
  },
  buttons: {
    shape: null,
    order: null,
    cart: null,
    whatsapp: null,
    messenger: null,
    call: null,
    orderLabel: "অর্ডার করুন",
    cartLabel: "কার্টে যোগ করুন",
    callLabel: "কল করুন",
    whatsappLabel: "WhatsApp Message",
    messengerLabel: "মেসেজ করতে ক্লিক করুন",
  },
  delivery: { enabled: true },
  texts: {
    deviceBlocked: "এই ডিভাইস থেকে ২৪ ঘণ্টায় একটি অর্ডার নেওয়া হয়। আরও পণ্য চাইলে আমাদের ফোন বা WhatsApp-এ জানান।",
    deliveryTime: "ডেলিভারি সময়: {min}–{max} দিন",
    thanksHeading: "আপনার অর্ডারটি সফলভাবে গ্রহণ করা হয়েছে!",
    confirmMessage: "আপনাকে ধন্যবাদ। আপনার অর্ডারটি আমরা পেয়েছি। খুব শীঘ্রই আমাদের প্রতিনিধি আপনার সঙ্গে যোগাযোগ করবেন।",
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

/** Replaces {name} placeholders with the given values; unknown placeholders stay as written. */
export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Inline style for the size and shape of a product page button. The class "pbtn" picks the phone or computer size. */
export function buttonShape(shape: UiSettings["buttons"]["shape"] | undefined) {
  if (!shape) return undefined;
  return {
    "--pb-m": `${shape.sizeMobile}px`,
    "--pb-d": `${shape.sizeDesktop}px`,
    fontSize: "var(--pb-fs)",
    fontWeight: shape.weight,
    borderRadius: `${shape.radius}px`,
    minHeight: `${shape.height}px`,
    height: "auto",
    paddingInline: `${shape.padX}px`,
  } as React.CSSProperties;
}

/** Inline style for a button whose colours the owner set; empty when the built-in look is kept. */
export function buttonColors(pair: { bg: string; fg: string } | null | undefined) {
  return pair ? { backgroundColor: pair.bg, backgroundImage: "none", color: pair.fg, borderColor: pair.bg } : undefined;
}
