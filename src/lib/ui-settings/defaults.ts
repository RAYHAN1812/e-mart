/** Light, zod-free pieces of the storefront UI settings, safe to import from client components. */
import type { UiSettings } from "./schema";

export type { UiSettings };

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

/** Replaces {name} placeholders with the given values; unknown placeholders stay as written. */
export function fillTemplate(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** Inline style for a button whose colours the owner set; empty when the built-in look is kept. */
export function buttonColors(pair: { bg: string; fg: string } | null | undefined) {
  return pair ? { backgroundColor: pair.bg, backgroundImage: "none", color: pair.fg, borderColor: pair.bg } : undefined;
}
