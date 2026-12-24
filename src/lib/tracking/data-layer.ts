/**
 * One place for every storefront tracking event. Events go to window.dataLayer (read by Google Tag Manager
 * and the Data Layer Checker) and, when the Meta Pixel is loaded, to its matching standard event.
 * Never pass names, phones, addresses or emails here: only products, prices and order numbers. The one exception is
 * `customer`, which only a purchase carries, and only after the visitor accepted that in the cookie message.
 */
export type TrackedItem = {
  item_id: string;
  item_name: string;
  item_category?: string;
  item_variant?: string;
  price: number; // taka, for reporting only; the database decides real totals
  quantity: number;
  /** Purchases only: taka taken off each piece by a coupon. */
  discount?: number;
};

/** Who placed the order, as saved with it. Only for the purchase event. */
export type TrackedCustomer = {
  first_name: string;
  last_name: string;
  /** International form, +8801XXXXXXXXX. */
  phone: string;
  country: string;
  address: string;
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
  /** True when the shop's server reports events to Meta as well (Conversions API). */
  __smCapi?: boolean;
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
/**
 * Set when the visitor accepted the cookie message that names their order details. Someone who accepted the older
 * message was told that no names, phone numbers or addresses are shared, so theirs stay out until they accept again.
 */
export const CUSTOMER_CONSENT_KEY = "sm_consent_customer";
const customerAllowed = () => {
  try {
    return (window as W).__smConsent === "granted" && localStorage.getItem(CUSTOMER_CONSENT_KEY) === "granted";
  } catch {
    return false;
  }
};
/** Ids the shop counts (6257) go out as numbers in a purchase; older ones with letters stay text. */
const numberId = (id: string) => (/^[1-9]\d{0,14}$/.test(id) ? Number(id) : id);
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

const cookie = (name: string) => document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]+)`))?.[1];

/** Has the shop's server report the same event, under the same id. Only after the visitor accepted tracking. */
function tellServer(event: TrackEvent, id: string, items: TrackedItem[], token?: string) {
  const w = window as W;
  if (!w.__smCapi || w.__smConsent !== "granted") return;
  if (event === "purchase" && !token) return;
  const send = () =>
    void fetch("/api/meta-event", {
      method: "POST",
      keepalive: true,
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        event,
        id,
        path: location.pathname,
        fbp: cookie("_fbp"),
        fbc: cookie("_fbc"),
        ...(event === "purchase"
          ? { token }
          : { items: items.map(({ item_id, quantity }) => ({ item_id, quantity })) }),
      }),
    }).catch(() => {});
  // Meta's own cookie is written once its tag has loaded; the first event of a visit waits a moment for it.
  if (cookie("_fbp")) send();
  else setTimeout(send, 5000);
}

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;

/** Pushes an event once per `key` (page lifetime), or once ever when `persist` is set (e.g. a purchase). */
export function track(
  event: TrackEvent,
  items: TrackedItem[],
  extra: {
    value?: number;
    transaction_id?: string;
    /** Taka, for purchases: the delivery charge. It is not part of `value`. */
    shipping?: number;
    key?: string;
    persist?: boolean;
    step?: string;
    /** For purchases: the order's own secret, so the server can look the sale up. It is never put on the dataLayer. */
    token?: string;
    /** For purchases: left out of every other event, and unless the visitor agreed. */
    customer?: TrackedCustomer | null;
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
  // The same id goes to the browser's Pixel and to the server's report, so Meta counts them once. A sale's id is its
  // order number, which already stands in transaction_id.
  const eventId = extra.transaction_id ?? newId();
  initConsent();
  const customer = event === "purchase" && extra.customer && customerAllowed() ? extra.customer : null;
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ ecommerce: null }); // clear the previous ecommerce object, as GTM expects
  w.dataLayer.push({
    event,
    // Every sale is the shop's own; the page or campaign it came from stands on the events before it and on the order.
    source: event === "purchase" ? "store" : trafficSource(),
    ...(event === "purchase" ? {} : { event_id: eventId }),
    ...(extra.step ? { checkout_step: extra.step } : {}),
    ecommerce: {
      currency: "BDT",
      value,
      ...(extra.transaction_id
        ? { transaction_id: event === "purchase" ? numberId(extra.transaction_id) : extra.transaction_id }
        : {}),
      ...(extra.shipping != null ? { shipping: extra.shipping } : {}),
      // Prices already hold any tax, and the client's structure asks for the field.
      ...(event === "purchase" ? { tax: 0 } : {}),
      items: event === "purchase" ? items.map((i) => ({ ...i, item_id: numberId(i.item_id) })) : items,
    },
    ...(customer ? { user_data: customer } : {}),
  });
  // Tag Manager remembers every value it was given, so the customer is taken out again before any later event.
  if (customer) w.dataLayer.push({ user_data: null });
  const meta = META[event];
  // When GTM is in use the Pixel belongs inside GTM (it reads the dataLayer); calling fbq here too would count twice.
  if (meta && !w.__smGtm && typeof w.fbq === "function") {
    w.fbq(
      "track",
      meta,
      {
        content_ids: items.map((i) => i.item_id),
        content_type: "product",
        value,
        currency: "BDT",
        num_items: items.reduce((n, i) => n + i.quantity, 0),
      },
      { eventID: eventId },
    );
  }
  if (meta) tellServer(event, eventId, items, extra.token);
}
