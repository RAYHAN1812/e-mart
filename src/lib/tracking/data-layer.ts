/**
 * One place for every storefront tracking event. Events go to window.dataLayer (read by Google Tag Manager
 * and the Data Layer Checker) and, when the Meta Pixel is loaded, to its matching standard event.
 * Never pass names, phones, addresses or emails here: only products, prices and order numbers. The one exception is
 * `customer`, which only a purchase carries, every time (owner's request, Dec 2026).
 */
export type TrackedItem = {
  item_id: string;
  item_name: string;
  item_brand?: string;
  item_category?: string;
  item_variant?: string;
  price: number; // taka, for reporting only; the database decides real totals
  quantity: number;
  /** Place in the event's list, from 0. Filled in by track(). */
  index?: number;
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

/**
 * The products of an event as ready-made values. The shop's script rules block Tag Manager's Custom JavaScript
 * variables, so a container can't work these out from `items`; it reads them as plain Data Layer Variables, for example
 * `ecommerce.content_ids`. Ids are text here, the form Meta's catalogue uses.
 */
export function readyValues(items: TrackedItem[]) {
  const list = (all: (string | undefined)[]) => [...new Set(all.filter(Boolean))].join(", ");
  return {
    content_type: "product",
    content_ids: items.map((i) => String(i.item_id)),
    contents: items.map((i) => ({ id: String(i.item_id), quantity: i.quantity, item_price: i.price })),
    num_items: items.reduce((n, i) => n + i.quantity, 0),
    content_name: list(items.map((i) => i.item_name)),
    content_category: list(items.map((i) => i.item_category)),
  };
}

const META: Partial<Record<TrackEvent, string>> = {
  view_item: "ViewContent",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
  purchase: "Purchase",
};

/** The id of a sale in every report of it, so ad tools count one order once. */
export const saleEventId = (orderNumber: string) => `order_${orderNumber}`;

const CONSENT_KEY = "sm_consent";
/** Saved next to CONSENT_KEY since the shop first named order details in its cookie message. */
export const CUSTOMER_CONSENT_KEY = "sm_consent_customer";
/** Ids the shop counts (6257) go out as numbers in a purchase; older ones with letters stay text. */
const numberId = (id: string) => (/^[1-9]\d{0,14}$/.test(id) ? Number(id) : id);
const CONSENT_TYPES = ["ad_storage", "analytics_storage", "ad_user_data", "ad_personalization"] as const;

/**
 * Google's tags read consent commands only when they arrive as the `arguments` object of a gtag() call. A plain array
 * (["consent", "update", …]) is ignored, which would leave consent at "denied".
 */
function gtag(..._args: unknown[]) {
  const w = window as W;
  w.dataLayer = w.dataLayer || [];
  // eslint-disable-next-line prefer-rest-params
  w.dataLayer.push(arguments as unknown as Record<string, unknown>);
}
const consentState = (v: "granted" | "denied") => Object.fromEntries(CONSENT_TYPES.map((k) => [k, v]));

/**
 * Puts the consent default on the dataLayer once, before the first event: "granted" once that is saved in the browser,
 * so the first event of a page isn't lost, otherwise "denied".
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

/** Tells already-queued and future tags that consent is given. */
export function grantConsent() {
  initConsent();
  const w = window as W;
  if (w.__smConsent === "granted") return;
  w.__smConsent = "granted";
  gtag("consent", "update", consentState("granted"));
}

const seen = new Set<string>();

const cookie = (name: string) => document.cookie.match(new RegExp(`(?:^|; )${name}=([^;]+)`))?.[1];

/** Has the shop's server report the same event, under the same id. Only with consent. */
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

/**
 * Pushes an event once per `key` (page lifetime), or once ever when `persist` is set (e.g. a purchase). A sale is known
 * by its order number alone, so an order staff changed in the meantime is still the same sale.
 */
export function track(
  event: TrackEvent,
  products: TrackedItem[],
  extra: {
    value?: number;
    transaction_id?: string;
    /** Taka, for purchases: the delivery charge. It is not part of `value`. */
    shipping?: number;
    /** The coupon code, once one is accepted. */
    coupon?: string;
    /** add_shipping_info: the delivery zone the shopper chose. */
    shipping_tier?: string;
    /** view_item_list: which list was seen. */
    list?: { id: string; name: string };
    key?: string;
    persist?: boolean;
    step?: string;
    /** For purchases: the order's own secret, so the server can look the sale up. It is never put on the dataLayer. */
    token?: string;
    /** For purchases: left out of every other event. */
    customer?: TrackedCustomer | null;
  } = {},
) {
  if (typeof window === "undefined") return;
  const w = window as W;
  if (w.__smEcom === false) return;
  const items = products.map((i, index) => ({ ...i, index }));
  const key =
    event === "purchase" && extra.transaction_id
      ? `purchase:${extra.transaction_id}`
      : (extra.key ??
        `${event}:${items.map((i) => `${i.item_id}x${i.quantity}`).join(",")}:${extra.transaction_id ?? ""}`);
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
  const ready = readyValues(items);
  // The same id goes to the browser's Pixel and to the server's report, so Meta counts them once.
  const eventId = event === "purchase" && extra.transaction_id ? saleEventId(extra.transaction_id) : newId();
  initConsent();
  const customer = event === "purchase" ? (extra.customer ?? null) : null;
  w.dataLayer = w.dataLayer || [];
  w.dataLayer.push({ ecommerce: null }); // clear the previous ecommerce object, as GTM expects
  w.dataLayer.push({
    event,
    event_id: eventId,
    // Seconds, the form Meta expects.
    event_time: Math.floor(Date.now() / 1000),
    // The page or campaign an order came from is saved with the order itself.
    source: "store",
    ...(extra.step ? { checkout_step: extra.step } : {}),
    ecommerce: {
      currency: "BDT",
      value,
      ...(extra.transaction_id
        ? { transaction_id: event === "purchase" ? numberId(extra.transaction_id) : extra.transaction_id }
        : {}),
      ...(extra.shipping != null ? { shipping: extra.shipping } : {}),
      ...(extra.coupon ? { coupon: extra.coupon } : {}),
      ...(extra.shipping_tier ? { shipping_tier: extra.shipping_tier } : {}),
      ...(extra.list ? { item_list_id: extra.list.id, item_list_name: extra.list.name } : {}),
      // Prices already hold any tax, and the client's structure asks for the field.
      ...(event === "purchase" ? { tax: 0 } : {}),
      items: event === "purchase" ? items.map((i) => ({ ...i, item_id: numberId(i.item_id) })) : items,
      ...ready,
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
        content_ids: ready.content_ids,
        content_type: "product",
        value,
        currency: "BDT",
        num_items: ready.num_items,
      },
      { eventID: eventId },
    );
  }
  // The server looks a sale up by its order number and works out the same id.
  if (meta) tellServer(event, event === "purchase" ? (extra.transaction_id ?? "") : eventId, items, extra.token);
}

let lastStart = { item: "", at: 0 };

/**
 * An order button that skips the cart: the product counts as added when it is pressed. Pressing the same button again
 * while the checkout is still opening is one press.
 */
export function trackOrderStart(item: TrackedItem) {
  const now = Date.now();
  const key = `${item.item_id}:${item.item_variant ?? ""}`;
  if (lastStart.item === key && now - lastStart.at < 3000) return;
  lastStart = { item: key, at: now };
  track("add_to_cart", [item], { key: `add_to_cart:${key}:${now}` });
}
