import { normalizePhone } from "@/lib/admin/phone-history";
import type { TrackedCustomer } from "./data-layer";

/** The customer of a saved order in the form the purchase event uses, or null without a real Bangladesh mobile number. */
export function purchaseCustomer(o: {
  customer_name: string;
  phone: string;
  address_line: string;
}): TrackedCustomer | null {
  const phone = normalizePhone(o.phone);
  if (!phone) return null;
  const [first_name = "", ...rest] = o.customer_name.trim().split(/\s+/);
  return {
    first_name,
    last_name: rest.join(" "),
    phone: `+88${phone}`,
    country: "bd",
    address: o.address_line.trim().replace(/\s+/g, " "),
  };
}

/**
 * The browser remembers each reported order, but a customer may open the same confirmation link later on another phone,
 * where nothing is remembered. After this long the page is a revisit, not a sale that just happened.
 */
const PURCHASE_WINDOW_MS = 24 * 60 * 60 * 1000;

/**
 * Whether the order confirmation page may report a purchase to Google Tag Manager.
 *
 * Checkouts that are held, rejected or incomplete never become orders (they stay in checkout_drafts), so this page
 * cannot open for them. Beyond that, an order that was cancelled, returned, refunded or whose online payment failed
 * or is still pending is not a completed sale and must not be counted. Cash on delivery counts when placed.
 */
export function shouldTrackPurchase(
  o: { status: string; payment_method: string; payment_status: string; placed_at: string },
  nowMs: number,
): boolean {
  if (nowMs - new Date(o.placed_at).getTime() > PURCHASE_WINDOW_MS) return false;
  if (["cancelled", "returned", "refunded"].includes(o.status)) return false;
  if (["failed", "refunded"].includes(o.payment_status)) return false;
  if (o.payment_method === "cod") return true;
  return o.payment_status === "paid" || o.payment_status === "partially_refunded";
}
