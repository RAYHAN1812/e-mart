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

export async function placeOrderAction(input: CheckoutInput) {
  const user = await getCurrentUser();
  return placeOrder(input, user?.id ?? null);
}

export async function saveDraftAction(input: DraftInput) {
  await saveDraft(input);
}
