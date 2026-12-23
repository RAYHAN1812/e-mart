"use server";
import { getCurrentUser } from "@/lib/auth/session";
import { getQuote, placeOrder, saveDraft, submittedResult } from "@/lib/checkout/server";
import type { CheckoutInput, DraftInput } from "@/lib/checkout/schema";
import { cartItems } from "@/lib/checkout/schema";
import {
  claimDeviceLock,
  DEVICE_KEY,
  deviceBusyText,
  deviceHash,
  deviceHasRecentOrder,
  releaseDeviceLock,
} from "@/lib/checkout/device-limit";
import { allow, clientIp } from "@/lib/rate-limit";
import { getUiSettings } from "@/lib/ui-settings/get";

/**
 * Many customers share one address on Bangladeshi mobile networks, so the per-IP limits only stop floods. The limits that
 * decide for one person are the phone number and the device (one order per 24 hours).
 */
const IP_LIMITS = { quote: 600, fees: 300, order: 40, draft: 300 } as const; // per 10 minutes

const tooManyOrders = "অনেকবার চেষ্টা করা হয়েছে। কয়েক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।";

export async function quoteAction(
  items: { variant_id: string; quantity: number; landing?: string }[],
  district: string,
  area: string,
  coupon?: string,
) {
  const parsed = cartItems.safeParse(items);
  if (!parsed.success) return null;
  // Limits coupon-code guessing; real shoppers never get near this.
  if (!(await allow("quote-ip", await clientIp(), IP_LIMITS.quote, 600))) return null;
  return getQuote(parsed.data, district.slice(0, 60), area.slice(0, 120), coupon?.slice(0, 32));
}

/**
 * The delivery charge this exact order would pay inside and outside Dhaka, for the two delivery choices.
 * Uses the same database calculation as the order itself, so per-product charges and offers are included.
 */
export async function deliveryFeesAction(
  items: { variant_id: string; quantity: number; landing?: string }[],
  coupon?: string,
) {
  const parsed = cartItems.safeParse(items);
  if (!parsed.success) return null;
  if (!(await allow("fees-ip", await clientIp(), IP_LIMITS.fees, 600))) return null;
  const c = coupon?.slice(0, 32);
  const [inside, outside] = await Promise.all([
    getQuote(parsed.data, "Dhaka", "dhanmondi", c),
    getQuote(parsed.data, "Rajshahi", "", c),
  ]);
  if (!inside?.zone || !outside?.zone) return null;
  return { inside: inside.delivery_fee, outside: outside.delivery_fee };
}

/** Places an order. Rate limits stop bots from flooding the shop with fake cash-on-delivery orders. */
export async function placeOrderAction(input: CheckoutInput) {
  if (input?.trap) return { ok: false as const, error: tooManyOrders, field: "" };
  const ip = await clientIp();
  const phone = String(input?.phone ?? "")
    .replace(/\D/g, "")
    .slice(-11);
  if (!(await allow("order-ip", ip, IP_LIMITS.order, 600)) || (phone && !(await allow("order-phone", phone, 5, 3600))))
    return { ok: false as const, error: tooManyOrders, field: "" };
  // The same attempt sent again (a dropped connection, a double tap) gets its first answer, not "one order per device".
  const earlier = await submittedResult(input?.checkoutKey);
  if (earlier) return earlier;
  // One order per device per 24 hours. Browsing and filling the form are never blocked, only placing a second order.
  const device = await deviceHash();
  // A short database lock stops two orders sent at the same moment from one browser both passing the check.
  if (!(await claimDeviceLock(device))) return { ok: false as const, error: deviceBusyText, field: "" };
  let placed = false;
  try {
    if (await deviceHasRecentOrder(device))
      return { ok: false as const, error: (await getUiSettings()).texts.deviceBlocked, field: "" };
    const user = await getCurrentUser();
    // Set on the server, so a visitor can't send their own value.
    const result = await placeOrder(
      { ...input, attribution: { ...(input?.attribution ?? {}), [DEVICE_KEY]: device } },
      user?.id ?? null,
    );
    placed = result.ok === true;
    return result;
  } finally {
    // Keep the lock only after a successful order (it expires on its own); a failed attempt can be retried at once.
    if (!placed) await releaseDeviceLock(device);
  }
}

export async function saveDraftAction(input: DraftInput) {
  if (!(await allow("draft-ip", await clientIp(), IP_LIMITS.draft, 600))) return;
  await saveDraft(input);
}
