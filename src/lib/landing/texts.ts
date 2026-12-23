import { quoteErrorText } from "@/lib/checkout/messages";

/**
 * The small texts of a landing page that belong to no section: labels, notices and messages of the page and its order
 * form, with their standard wording. A page saves only its own wording, in `config.texts`. A text saved blank is not
 * shown. Words in {braces} are filled in when the page is drawn; {shop} is what the shop itself uses in that place.
 * Zod-free, because the order form in the shopper's browser reads it. Names and hints for staff: text-fields.ts.
 */
export const LANDING_TEXTS = {
  call_button: "{phone}",
  wa_message: 'Assalamu Alaikum! I want to order "{product}".',
  bar_button: "{button}",
  rating_label: "Customer reviews",
  review_verified: "Verified buyer",
  cd_days: "Days",
  cd_hours: "Hrs",
  cd_minutes: "Min",
  cd_seconds: "Sec",
  footer_copy: "© {brand}.",
  footer_returns: "Return policy",
  footer_privacy: "Privacy policy",

  option_title: "অপশন নির্বাচন করুন",
  pack_saving: "সাশ্রয় {amount}",
  pack_low_stock: "পর্যাপ্ত স্টক নেই",
  pack_sold_out: "স্টক শেষ",
  free_badge: "ফ্রি ডেলিভারি",
  chosen_label: "নির্বাচিত মূল্য",
  chosen_pack: "{pack} • {quantity} পিস",
  chosen_count: "{quantity} × {price}",
  out_of_stock: "দুঃখিত, পণ্যটি এখন স্টকে নেই।",

  area_inside: "{shop}",
  area_outside: "{shop}",
  sum_quantity: "পরিমাণ: {quantity}",
  sum_subtotal: "পণ্যের মূল্য",
  sum_discount: "ছাড়",
  sum_delivery: "ডেলিভারি চার্জ ({area})",
  sum_free: "ফ্রি ডেলিভারি",
  sum_choose_area: "জেলা নির্বাচন করুন",
  sum_offer: "ফ্রি ডেলিভারি অফার প্রযোজ্য",
  sum_time: "{shop}",
  sum_total: "সর্বমোট",
  co_terms: "অর্ডার করলে আপনি আমাদের {terms} ও {returns} মেনে নিচ্ছেন। আপনার তথ্য কীভাবে ব্যবহার হয়: {privacy}।",
  co_terms_link: "শর্তাবলী",
  co_returns_link: "রিটার্ন পলিসি",
  co_privacy_link: "গোপনীয়তা নীতি",

  thanks_heading: "{shop}",
  thanks_message: "{shop}",
  thanks_number: "অর্ডার নম্বর: {number}",
  thanks_status: "{shop}",
  thanks_link: "আমার অর্ডার দেখুন",
  received_heading: "ধন্যবাদ!",
  received_message: "{shop}",

  msg_placing: "অর্ডার হচ্ছে…",
  msg_calculating: "মোট দাম হিসাব হচ্ছে, একটু অপেক্ষা করুন।",
  msg_confirm: "মোট {total}। অর্ডার নিশ্চিত করতে আবার চাপুন।",
  msg_loading_total: "মোট দাম আনা যাচ্ছে না। আবার চেষ্টা করা হচ্ছে…",
  err_name: "আপনার নাম লিখুন",
  err_phone: "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)",
  err_email: "সঠিক ইমেইল ঠিকানা দিন",
  err_address: "আপনার সম্পূর্ণ ঠিকানা লিখুন",
  err_area: "ডেলিভারি এলাকা নির্বাচন করুন",
  err_offline: "ইন্টারনেট সংযোগে সমস্যা হয়েছে। আপনার তথ্য ঠিক আছে, আবার অর্ডার বাটনে চাপুন।",
  err_other: "এই পণ্যগুলো এখন অর্ডার করা যাচ্ছে না।",
  err_unavailable: quoteErrorText.unavailable!,
  err_stock: quoteErrorText.insufficient_stock!,
  err_area_closed: quoteErrorText.area_closed!,
  err_pack_changed: quoteErrorText.pack_changed!,
  err_price_changed: quoteErrorText.price_changed!,
};

export type LandingTextKey = keyof typeof LANDING_TEXTS;
/** A page's own wording, by key. Anything not in it has the standard wording. */
export type LandingTexts = Partial<Record<string, string>>;

export const isLandingText = (key: string): key is LandingTextKey => Object.hasOwn(LANDING_TEXTS, key);

/** Without these a shopper would not know what they pay, where it goes, or why the order did not go through. */
export const needsText = (key: LandingTextKey) =>
  /^(err|msg|area)_/.test(key) ||
  ["out_of_stock", "sum_discount", "sum_delivery", "sum_choose_area", "sum_total", "received_message"].includes(key);

export const MAX_LANDING_TEXT = 400;

/** The wording with its {braces} still in it. "" means: show nothing. */
export function rawText(texts: LandingTexts | undefined, key: LandingTextKey): string {
  const own = texts?.[key]?.trim();
  return own === undefined || (!own && needsText(key)) ? LANDING_TEXTS[key] : own;
}

/** The wording as the shopper reads it. "" means: show nothing. */
export function textOf(
  texts: LandingTexts | undefined,
  key: LandingTextKey,
  vars: Record<string, string | number | undefined> = {},
): string {
  return rawText(texts, key)
    .replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? "") : m))
    .replace(/\s*\(\s*\)/g, "")
    .trim();
}

/** The page's name for a delivery area, or the shop's. Only the two areas of the order form can have their own. */
export function areaText(texts: LandingTexts | undefined, code: string, shop: string): string {
  const key = code === "dhaka_city" ? "area_inside" : code === "outside_dhaka" ? "area_outside" : null;
  return key ? textOf(texts, key, { shop }) : shop;
}

/** The page's own wording for a message that came from the server in its standard wording. */
export function ownMessage(texts: LandingTexts | undefined, message: string): string {
  const key = Object.keys(texts ?? {}).find(
    (k): k is LandingTextKey => k.startsWith("err_") && isLandingText(k) && LANDING_TEXTS[k] === message,
  );
  return key ? textOf(texts, key) : message;
}

/** A wording set, or taken away when it is the standard one, so the page keeps following the standard. */
export function withText(texts: LandingTexts, key: LandingTextKey, value: string): Record<string, string> {
  const next = { ...texts } as Record<string, string>;
  if (value === LANDING_TEXTS[key]) delete next[key];
  else next[key] = value;
  return next;
}

/** Saved wordings that can be read. Unknown names are dropped, long ones are cut. */
export function cleanTexts(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw))
    if (isLandingText(k) && typeof v === "string") out[k] = v.trim().slice(0, MAX_LANDING_TEXT);
  return out;
}
