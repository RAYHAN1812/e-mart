/**
 * Whether the order confirmation page may report a purchase to Google Tag Manager.
 *
 * Checkouts that are held, rejected or incomplete never become orders (they stay in checkout_drafts), so this page
 * cannot open for them. Beyond that, an order that was cancelled, returned, refunded or whose online payment failed
 * or is still pending is not a completed sale and must not be counted. Cash on delivery counts when placed.
 */
export function shouldTrackPurchase(o: { status: string; payment_method: string; payment_status: string }): boolean {
  if (["cancelled", "returned", "refunded"].includes(o.status)) return false;
  if (["failed", "refunded"].includes(o.payment_status)) return false;
  if (o.payment_method === "cod") return true;
  return o.payment_status === "paid" || o.payment_status === "partially_refunded";
}
