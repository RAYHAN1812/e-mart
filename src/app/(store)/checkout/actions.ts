"use server";
import { getCurrentUser } from "@/lib/auth/session";
import { getCheckoutPrefill } from "@/lib/account/prefill";
import { rememberOrder } from "@/lib/checkout/order-cookie";
import { getReceipt } from "@/lib/checkout/receipt";
import {
  deliveryFees,
  enabledPaymentMethods,
  getQuote,
  placeOrder,
  receiveAsIncomplete,
  submittedResult,
  type PlaceResult,
  checkoutTerms,
} from "@/lib/checkout/server";
import type { CheckoutInput } from "@/lib/checkout/schema";
import { cartItems } from "@/lib/checkout/schema";
import {
  claimDeviceLock,
  DEVICE_KEY,
  deviceBusyText,
  deviceHash,
  deviceHasRecentOrder,
  releaseDeviceLock,
} from "@/lib/checkout/device-limit";
import { within, clientIp } from "@/lib/rate-limit";
import { getStoreStatus } from "@/lib/store-status/get";
import { pauseMessage } from "@/lib/store-status/status";

const tooManyOrders = "অনেকবার চেষ্টা করা হয়েছে। কয়েক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।";

export async function quoteAction(
  items: { variant_id: string; quantity: number; landing?: string; pack?: string }[],
  district: string,
  area: string,
  coupon?: string,
) {
  const parsed = cartItems.safeParse(items);
  if (!parsed.success) return null;
  // Limits coupon-code guessing; real shoppers never get near this.
  if (!(await within("quote-ip", await clientIp()))) return null;
  return getQuote(parsed.data, district.slice(0, 60), area.slice(0, 120), coupon?.slice(0, 32));
}

/**
 * The delivery charge this exact order would pay inside and outside Dhaka, for the two delivery choices.
 * Uses the same database calculation as the order itself, so per-product charges and offers are included.
 */
export async function deliveryFeesAction(
  items: { variant_id: string; quantity: number; landing?: string; pack?: string }[],
  coupon?: string,
) {
  const parsed = cartItems.safeParse(items);
  if (!parsed.success) return null;
  if (!(await within("fees-ip", await clientIp()))) return null;
  const c = coupon?.slice(0, 32);
  const shop = await deliveryFees();
  if (!shop) return null;
  // Only the areas the shop delivers to are asked for.
  const [inside, outside] = await Promise.all([
    shop.inside === null ? null : getQuote(parsed.data, "Dhaka", "dhanmondi", c),
    shop.outside === null ? null : getQuote(parsed.data, "Rajshahi", "", c),
  ]);
  return {
    ...shop,
    inside: inside?.zone ? inside.delivery_fee : shop.inside,
    outside: outside?.zone ? outside.delivery_fee : shop.outside,
  };
}

/** What the order form needs when it opens inside a product page: payment, delivery and a signed-in customer's details. */
export async function checkoutSetupAction() {
  const [methods, fees, prefill, terms] = await Promise.all([
    enabledPaymentMethods(),
    deliveryFees(),
    getCheckoutPrefill(),
    checkoutTerms(),
  ]);
  return { methods, fees, prefill, terms };
}

/**
 * A saved order with the message for its customer. Without that message the order still counts as placed. The order's
 * secret goes into a cookie scripts can't read, never to the page or an address; the sale is reported by the order's own
 * page (/order-success), so its details are left out here.
 */
async function withReceipt(result: PlaceResult) {
  if (!result.ok) return result;
  const { number, token, total } = result;
  await rememberOrder(number, token);
  const found = await getReceipt(number, token).catch(() => null);
  return { ok: true as const, number, total, receipt: found ? { ...found.receipt, purchase: null } : null };
}

/** Places an order. Rate limits stop bots from flooding the shop with fake cash-on-delivery orders. */
export async function placeOrderAction(input: CheckoutInput) {
  if (input?.trap) return { ok: false as const, error: tooManyOrders, field: "" };
  const ip = await clientIp();
  const phone = String(input?.phone ?? "")
    .replace(/\D/g, "")
    .slice(-11);
  if (!(await within("order-ip", ip)) || (phone && !(await within("order-phone", phone))))
    return { ok: false as const, error: tooManyOrders, field: "" };
  // The same attempt sent again (a dropped connection, a double tap) gets its first answer, not "one order per device".
  const earlier = await submittedResult(input?.checkoutKey);
  if (earlier) return withReceipt(earlier);
  const status = await getStoreStatus();
  if (status.ordersPaused) return { ok: false as const, error: pauseMessage(status), field: "" };
  // One order per device per 24 hours. Browsing and filling the form are never blocked, only placing a second order.
  const device = await deviceHash();
  // A short database lock stops two orders sent at the same moment from one browser both passing the check.
  if (!(await claimDeviceLock(device))) {
    // The lock outlives an order by some seconds, so this can be a second order too.
    if (await deviceHasRecentOrder(device)) return withReceipt(await receiveAsIncomplete(input));
    return { ok: false as const, error: deviceBusyText, field: "" };
  }
  let placed = false;
  try {
    // The shopper is not told about the limit: they see what every incomplete order shows.
    if (await deviceHasRecentOrder(device)) return await withReceipt(await receiveAsIncomplete(input));
    const user = await getCurrentUser();
    // Set on the server, so a visitor can't send their own value.
    const result = await placeOrder(
      { ...input, attribution: { ...(input?.attribution ?? {}), [DEVICE_KEY]: device } },
      user?.id ?? null,
    );
    placed = result.ok === true;
    return await withReceipt(result);
  } finally {
    // Keep the lock only after a successful order (it expires on its own); a failed attempt can be retried at once.
    if (!placed) await releaseDeviceLock(device);
  }
}
