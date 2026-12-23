/**
 * One place for every storefront tracking event. Events go to window.dataLayer (read by Google Tag Manager
 * and the Data Layer Checker) and, when the Meta Pixel is loaded, to its matching standard event.
 * Never pass names, phones, addresses or emails here: only products, prices and order numbers.
 */
export type TrackedItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_variant?: string;
  price: number; // taka, for reporting only; the database decides real totals
  quantity: number;
};

export type TrackEvent =
  | "view_landing_page"
  | "select_item"
  | "view_item"
  | "view_item_list"
  | "add_to_cart"
  | "remove_from_cart"
  | "begin_checkout"
  | "add_shipping_info"
  | "purchase"
  | "checkout_incomplete";

type W = Window & {
  /** Set from the admin tracking settings: false turns the ecommerce events off. */
  __smEcom?: boolean;
  /** True when Google Tag Manager is the one loading tags (the Pixel then lives inside it). */
  __smGtm?: boolean;
  /** The consent state already put on the dataLayer for this page. */
  __smConsent?: "granted" | "denied";
  dataLayer?: Record<string, unknown>[];
  fbq?: (...a: unknown[]) => void;
};

/** Paisa to taka for tracking values only. */
export const takaOf = (paisa: number) => Math.round(paisa) / 100;

export const sumValue = (items: TrackedItem[]) =>
  Math.round(items.reduce((n, i) => n + i.price * i.quantity * 100, 0)) / 100;

const META: Partial<Record<TrackEvent, string>> = {
  view_item: "ViewContent",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
  purchase: "Purchase",
};

/** Where the visitor came from: a landing page slug, a utm_source, or the plain store. */
export function trafficSource(): string {
  try {
    const lp = location.pathname.match(/^\/lp\/([^/]+)/);
    if (lp) return `landing:${lp[1]}`;
    const utm = new URLSearchParams(location.search).get("utm_source");
    if (utm) sessionStorage.setItem("sm_src", utm.slice(0, 40));
    return sessionStorage.getItem("sm_src") || "store";
  } catch {
    return "store";
  }
}

const CONSENT_KEY = "sm_consent";
const CONSENT_TYPES = ["ad_storage", "analytics_storage", "ad_user_data", "ad_personalization"] as const;

/**
 * Google's tags read consent commands only when they arrive as the `arguments` object of a gtag() call. A plain array
 * (["consent", "update", …]) is ignored, which would leave consent at "denied" after the visitor accepted.
 */
function gtag(..._args: unknown[]) {
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  w.dataLayer.push(arguments as unknown as Record<string, unknown>);
}
const consentState = (v: "granted" | "denied") => Object.fromEntries(CONSENT_TYPES.map((k) => [k, v]));

/**
 * Puts the consent default on the dataLayer once, before the first event: "denied" until the visitor accepts, or
 * "granted" straight away for someone who accepted on an earlier visit, so the first event of a page isn't lost.
 */
export function initConsent() {
  const w = window as W;
  if (w.__smConsent) return;
  let saved = false;
  try {
    saved = navigator.doNotTrack !== "1" && localStorage.getItem(CONSENT_KEY) === "granted";
  } catch {
    // Storage blocked: treated as not accepted.
  }
  w.__smConsent = saved ? "granted" : "denied";
  gtag("consent", "default", consentState(w.__smConsent));
}

/** Tells already-queued and future tags that the visitor accepted. */
export function grantConsent() {
  initConsent();
  const w = window as W;
  if (w.__smConsent === "granted") return;
  w.__smConsent = "granted";
  gtag("consent", "update", consentState("granted"));
}

const seen = new Set<string>();

/** Pushes an event once per `key` (page lifetime), or once ever when `persist` is set (e.g. a purchase). */
export function track(
  event: TrackEvent,
  items: TrackedItem[],
  extra: {
    value?: number;
    transaction_id?: string;
    /** Taka, for purchases: the delivery charge and the tax. Neither is part of `value`. */
    shipping?: number;
    tax?: number;
    key?: string;
    persist?: boolean;
    step?: string;
  } = {},
) {
  if (typeof window === "undefined") return;
  const w = window as W;
  if (w.__smEcom === false) return;
  const key =
    extra.key ?? `${event}:${items.map((i) => `${i.item_id}x${i.quantity}`).join(",")}:${extra.transaction_id ?? ""}`;
  if (seen.has(key)) return;
  seen.add(key);
  try {
    if (extra.persist) {
      const k = `sm_tr_${key}`;
      if (localStorage.getItem(k)) return;
      // Claim it with a random token and read it back, so two tabs opened together can't both fire.
      const token = Math.random().toString(36).slice(2);
      localStorage.setItem(k, token);
      if (localStorage.getItem(k) !== token) return;
    }
  } catch {
    // Storage blocked: the in-page guard above still prevents repeats.
  }
  const value = extra.value ?? sumValue(items);
  initConsent();
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ ecommerce: null }); // clear the previous ecommerce object, as GTM expects
  w.dataLayer.push({
    event,
    // Every sale is the shop's own; the page or campaign it came from stands on the events before it and on the order.
    source: event === "purchase" ? "store" : trafficSource(),
    ...(extra.step ? { checkout_step: extra.step } : {}),
    ecommerce: {
      currency: "BDT",
      value,
      ...(extra.transaction_id ? { transaction_id: extra.transaction_id } : {}),
      ...(extra.shipping != null ? { shipping: extra.shipping } : {}),
      ...(extra.tax != null ? { tax: extra.tax } : {}),
      items,
    },
  });
  const meta = META[event];
  // When GTM is in use the Pixel belongs inside GTM (it reads the dataLayer); calling fbq here too would count twice.
  if (meta && !w.__smGtm && typeof w.fbq === "function") {
    w.fbq("track", meta, {
      content_ids: items.map((i) => i.item_id),
      content_type: "product",
      value,
      currency: "BDT",
      num_items: items.reduce((n, i) => n + i.quantity, 0),
    });
  }
}
