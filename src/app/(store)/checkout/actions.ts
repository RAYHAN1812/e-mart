"use server";
import { getCurrentUser } from "@/lib/auth/session";
import { getQuote, placeOrder, saveDraft } from "@/lib/checkout/server";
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
  if (!(await allow("quote-ip", await clientIp(), 120, 600))) return null;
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
  const ip = await clientIp();
  const phone = String(input?.phone ?? "")
    .replace(/\D/g, "")
    .slice(-11);
  if (!(await allow("order-ip", ip, 8, 600)) || (phone && !(await allow("order-phone", phone, 5, 3600))))
    return { ok: false as const, error: tooManyOrders, field: "" };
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
  if (!(await allow("draft-ip", await clientIp(), 60, 600))) return;
  await saveDraft(input);
}
