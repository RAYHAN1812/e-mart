"use server";
import { getCurrentUser } from "@/lib/auth/session";
import { getQuote, placeOrder, saveDraft } from "@/lib/checkout/server";
import type { CheckoutInput, DraftInput } from "@/lib/checkout/schema";
import { cartItems } from "@/lib/checkout/schema";

export async function quoteAction(
  items: { variant_id: string; quantity: number }[],
  district: string,
  area: string,
  coupon?: string,
) {
  const parsed = cartItems.safeParse(items);
  if (!parsed.success) return null;
  return getQuote(parsed.data, district.slice(0, 60), area.slice(0, 120), coupon?.slice(0, 32));
}

/**
 * The delivery charge this exact order would pay inside and outside Dhaka, for the two delivery choices.
 * Uses the same database calculation as the order itself, so per-product charges and offers are included.
 */
export async function deliveryFeesAction(items: { variant_id: string; quantity: number }[], coupon?: string) {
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

export async function placeOrderAction(input: CheckoutInput) {
  const user = await getCurrentUser();
  return placeOrder(input, user?.id ?? null);
}

export async function saveDraftAction(input: DraftInput) {
  await saveDraft(input);
}
