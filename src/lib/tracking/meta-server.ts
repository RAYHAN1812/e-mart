import "server-only";
import type { TrackedItem } from "./data-layer";

/** The Meta events the shop's own server can report, by the name the browser uses. */
export const META_EVENTS = {
  view_item: "ViewContent",
  add_to_cart: "AddToCart",
  begin_checkout: "InitiateCheckout",
  purchase: "Purchase",
} as const;
export type MetaEvent = keyof typeof META_EVENTS;

/** Off until the owner adds both the pixel id and the access token to the deployment. */
export function metaServerSetup() {
  const pixel = process.env.NEXT_PUBLIC_META_PIXEL_ID?.trim() ?? "";
  const token = process.env.META_CAPI_ACCESS_TOKEN?.trim() ?? "";
  return /^\d{5,20}$/.test(pixel) && token.length > 20 ? { pixel, token } : null;
}

export type MetaVisit = {
  eventId: string;
  /** The page, without its query string. */
  url: string;
  userAgent: string;
  /** Meta's own browser ids. Without one of them Meta can't match the visit, so nothing is sent. */
  fbp?: string;
  fbc?: string;
};

/**
 * One event for Meta's Conversions API. It holds products, amounts, the browser name and Meta's own cookie ids only:
 * never a name, phone number, email, address or IP address.
 */
export function metaPayload(
  event: MetaEvent,
  visit: MetaVisit,
  items: Pick<TrackedItem, "item_id" | "quantity">[],
  sale: { value: number; orderId: string } | null,
  nowMs: number,
) {
  return {
    event_name: META_EVENTS[event],
    event_time: Math.floor(nowMs / 1000),
    // The browser's Pixel sends the same id, so Meta counts the two as one.
    event_id: visit.eventId,
    action_source: "website",
    event_source_url: visit.url,
    user_data: {
      client_user_agent: visit.userAgent,
      ...(visit.fbp ? { fbp: visit.fbp } : {}),
      ...(visit.fbc ? { fbc: visit.fbc } : {}),
    },
    custom_data: {
      content_type: "product",
      content_ids: items.map((i) => i.item_id),
      contents: items.map((i) => ({ id: i.item_id, quantity: i.quantity })),
      // Amounts only for a sale, and only as the database has them.
      ...(sale ? { currency: "BDT", value: sale.value, order_id: sale.orderId } : {}),
    },
  };
}

/** Sends one event. Returns whether Meta took it; a problem never reaches the shopper. */
export async function sendToMeta(payload: ReturnType<typeof metaPayload>): Promise<boolean> {
  const setup = metaServerSetup();
  if (!setup) return false;
  const version = /^v\d{1,2}\.\d$/.test(process.env.META_GRAPH_VERSION ?? "")
    ? process.env.META_GRAPH_VERSION
    : "v25.0";
  const test = process.env.META_TEST_EVENT_CODE?.trim();
  try {
    const res = await fetch(`https://graph.facebook.com/${version}/${setup.pixel}/events`, {
      method: "POST",
      // In a header, so the token never stands in an address that gets logged.
      headers: { "content-type": "application/json", authorization: `Bearer ${setup.token}` },
      body: JSON.stringify({ data: [payload], ...(test ? { test_event_code: test } : {}) }),
      signal: AbortSignal.timeout(4000),
      cache: "no-store",
    });
    if (!res.ok) console.error("meta event refused", res.status);
    return res.ok;
  } catch (e) {
    console.error("meta event failed", e instanceof Error ? e.name : "unknown");
    return false;
  }
}
