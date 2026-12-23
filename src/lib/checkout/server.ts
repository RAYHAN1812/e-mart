import type { z } from "zod";
import { getTrackingIds } from "@/lib/catalog/tracking-ids";
import "server-only";
import { noteProblem } from "@/lib/monitor";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { getDeliveryZones } from "@/lib/catalog/queries";
import {
  checkoutSchema,
  couponErrorText,
  draftSchema,
  quoteErrorText,
  type CheckoutInput,
  type DraftInput,
} from "./schema";
import type { Quote } from "./types";
import { getVerificationSettings, verifyCustomer } from "./verify-server";
import type { Verification } from "./verification";

export type PlaceResult =
  | { ok: true; number: string; token: string; total: number }
  /** Held for staff review. The text is generic on purpose: shoppers never see any verification detail. */
  | { ok: false; pending: true; error: string }
  | { ok: false; pending?: undefined; error: string; field?: string; quote?: Quote };

export const PENDING_MESSAGE = "আপনার অর্ডারের অনুরোধ গ্রহণ করা হয়েছে। আমাদের প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।";

/** The one delivery and price calculation, used by cart, checkout and landing pages. */
export async function getQuote(
  items: { variant_id: string; quantity: number; landing?: string; pack?: string }[],
  district = "",
  area = "",
  coupon?: string,
) {
  // Quotes run with the server key: the public API can't call compute_quote (coupon guessing).
  if (!serverEnv.SUPABASE_SECRET_KEY) return null;
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("compute_quote", {
    p_items: items,
    p_district: district,
    p_area: area,
    p_coupon: coupon || null,
  });
  if (error) {
    await noteProblem("order", "Work out the total", error);
    return null;
  }
  const quote = data as Quote;
  // The short ids are only for ads; without them the uuid is sent and the total still shows.
  const ids = await getTrackingIds().catch((): Record<string, string> => ({}));
  for (const l of quote.lines ?? []) l.tracking_id = ids[l.product_id];
  return quote;
}

async function paymentSettings() {
  const db = createSupabasePublicClient();
  const { data } = await db!
    .from("settings")
    .select("key, value")
    .in("key", ["checkout.payment_methods", "checkout.rules"]);
  const get = (k: string) => (data ?? []).find((r) => r.key === k)?.value as Record<string, unknown> | undefined;
  return {
    methods: (get("checkout.payment_methods") ?? { cod: true }) as Record<string, boolean>,
    maxCod: Number(get("checkout.rules")?.max_cod_total ?? 5_000_000),
  };
}

export async function enabledPaymentMethods() {
  return (await paymentSettings()).methods;
}

/** The order already created for this checkout attempt, if any. */
async function orderForCheckout(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  checkoutKey: string,
): Promise<Extract<PlaceResult, { ok: true }> | null> {
  const { data } = await admin
    .from("orders")
    .select("number, tracking_token, grand_total")
    .eq("attribution->>checkout_key", checkoutKey)
    .maybeSingle();
  return data ? { ok: true, number: data.number, token: data.tracking_token, total: data.grand_total } : null;
}

/**
 * What this checkout attempt already led to: its order, or the "we received it" answer if it is held for review.
 * Lets a shopper whose connection dropped press the button again and get the first answer back.
 */
export async function submittedResult(checkoutKey: unknown): Promise<PlaceResult | null> {
  if (typeof checkoutKey !== "string" || !/^[0-9a-f-]{36}$/i.test(checkoutKey)) return null;
  const admin = createSupabaseAdminClient();
  const order = await orderForCheckout(admin, checkoutKey);
  if (order) return order;
  const { data } = await admin
    .from("checkout_drafts")
    .select("id")
    .eq("checkout_key", checkoutKey)
    .in("status", ["held", "rejected"])
    .maybeSingle();
  return data ? { ok: false, pending: true, error: PENDING_MESSAGE } : null;
}

/**
 * Places an order. Prices, delivery and stock are decided by place_order in the database; this only
 * validates input. The same checkout key always returns the same order, so double submits are safe.
 */
export async function placeOrder(
  raw: CheckoutInput,
  userId: string | null,
  opts: { skipVerification?: boolean; verification?: Verification } = {},
): Promise<PlaceResult> {
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "তথ্য সঠিক নয়। আবার দেখুন।", field: String(issue?.path[0] ?? "") };
  }
  const v = parsed.data;
  const admin = createSupabaseAdminClient();

  const existing = await orderForCheckout(admin, v.checkoutKey);
  if (existing) return existing;

  const { methods, maxCod } = await paymentSettings();
  if (!methods[v.payment]) return { ok: false, error: quoteErrorText.method_unavailable, field: "payment" };
  if (v.payment === "cod" && v.expectedTotal > maxCod)
    return { ok: false, error: quoteErrorText.cod_limit, field: "payment" };

  // A repeat submit of a checkout that is already held for review gets the same answer, never a second record.
  const held = opts.skipVerification
    ? { data: null }
    : await admin.from("checkout_drafts").select("id").eq("checkout_key", v.checkoutKey).maybeSingle();
  if (held.data) return { ok: false, pending: true, error: PENDING_MESSAGE };

  let verification = opts.verification ?? null;
  if (!opts.skipVerification) {
    const rules = await getVerificationSettings();
    if (rules.enabled) {
      // Invalid carts and prices are reported by place_order as usual; only a checkout that could be placed is checked.
      const quote = await getQuote(v.items, v.district, v.area, v.coupon);
      if (quote && !quote.errors?.length) {
        verification = await verifyCustomer(v.phone, rules);
        if (verification.decision === "hold") {
          // Another submit of this same checkout may have become an order while the providers were answering.
          const placed = await orderForCheckout(admin, v.checkoutKey);
          if (placed) return placed;
          if (await holdCheckout(v, quote, verification)) return { ok: false, pending: true, error: PENDING_MESSAGE };
          // Nothing was saved, so telling the shopper "received" would lose the sale: place the normal order instead.
          // The result is kept with the order, so staff still see why it should be checked before dispatch.
          verification = {
            ...verification,
            reasons: [...verification.reasons, "It couldn't be saved for review, so a normal order was placed."],
          };
        }
      }
    }
  }

  const attribution: Record<string, string> = { ...(v.attribution ?? {}), checkout_key: v.checkoutKey };
  if (v.draftKey) attribution.draft_key = v.draftKey;
  if (v.source) attribution.source = v.source;

  const { data, error } = await admin.rpc("place_order", {
    p: {
      user_id: userId,
      customer: { name: v.name, phone: v.phone, email: v.email ?? null },
      address: { division: v.division, district: v.district, area: v.area, address_line: v.address },
      payment_method: v.payment,
      coupon_code: v.coupon || null,
      note: v.note || null,
      items: v.items,
      expected_total: v.expectedTotal,
      attribution,
    },
  });

  if (error) {
    // A parallel submit with the same key won the race: return its order.
    if (error.code === "23505") {
      const again = await orderForCheckout(admin, v.checkoutKey);
      if (again) return again;
    }
    const quote = (await getQuote(v.items, v.district, v.area, v.coupon)) ?? undefined;
    if (error.message.includes("total_changed")) return { ok: false, error: quoteErrorText.price_changed, quote };
    if (error.message.includes("coupon_invalid")) {
      const code = (error.details ?? "").trim();
      return { ok: false, error: couponErrorText[code] ?? quoteErrorText.invalid_coupon, field: "coupon", quote };
    }
    if (error.message.includes("checkout_invalid")) {
      let code = "unavailable";
      try {
        code = (JSON.parse(error.details ?? "[]") as { code: string }[])[0]?.code ?? code;
      } catch {}
      return { ok: false, error: quoteErrorText[code] ?? quoteErrorText.unavailable, quote };
    }
    for (const k of ["invalid_phone", "invalid_name", "invalid_address"]) {
      if (error.message.includes(k)) return { ok: false, error: quoteErrorText[k] };
    }
    if (error.message.includes("customer_blocked"))
      return { ok: false, error: "এই নম্বর থেকে অর্ডার নেওয়া যাচ্ছে না। অনুগ্রহ করে আমাদের সাথে যোগাযোগ করুন।" };
    await noteProblem("order", "Place an order", error);
    return { ok: false, error: "অর্ডার সম্পন্ন করা যায়নি। একটু পরে আবার চেষ্টা করুন।" };
  }

  const r = data as { number: string; tracking_token: string; grand_total: number };
  if (verification) await saveOrderVerification(r.number, verification);
  return { ok: true, number: r.number, token: r.tracking_token, total: r.grand_total };
}

/** Keeps the verification result with the order (staff-only table). A failure here never blocks the order. */
export async function saveOrderVerification(orderNumber: string, verification: Verification) {
  const admin = createSupabaseAdminClient();
  const { data: o } = await admin.from("orders").select("id").eq("number", orderNumber).maybeSingle();
  if (!o) return;
  const { error } = await admin
    .from("order_verifications")
    .upsert({ order_id: o.id, verification }, { onConflict: "order_id" });
  if (error) await noteProblem("order", "Save the delivery check with the order", error);
}

/**
 * Saves a checkout that failed the rules as an incomplete order for staff to review: the whole submission, the
 * quote at that moment and every provider's answer. No order exists until staff approve it.
 * Returns false when nothing could be saved, so the caller never confirms a submission that was lost.
 */
async function holdCheckout(
  v: z.output<typeof checkoutSchema>,
  quote: Quote,
  verification: Verification,
): Promise<boolean> {
  const admin = createSupabaseAdminClient();
  const row = {
    source: v.source ?? "checkout",
    customer_name: v.name,
    phone: v.phone,
    email: v.email ?? null,
    division: v.division,
    district: v.district,
    area: v.area,
    address_line: v.address,
    note: v.note ?? null,
    items: v.items,
    subtotal: quote.subtotal,
    attribution: v.attribution ?? {},
    status: "held",
    checkout_key: v.checkoutKey,
    payment_method: v.payment,
    coupon_code: v.coupon || null,
    expected_total: v.expectedTotal,
    quote,
    verification,
    hold_reason: verification.reasons.join(" ").slice(0, 600),
    held_at: new Date().toISOString(),
  };
  const drafts = () => admin.from("checkout_drafts");
  /** The shopper's open draft for this checkout becomes the held record, so there is one entry, not two. */
  const upgradeDraft = async () => {
    if (!v.draftKey) return false;
    const { data } = await drafts().update(row).eq("session_key", v.draftKey).eq("status", "open").select("id");
    return !!data?.length;
  };
  if (await upgradeDraft()) return true;
  // Nothing typed was saved yet. Taking the draft's own key makes the late save below find this record and stop.
  if (v.draftKey) {
    const { error } = await drafts().insert({ ...row, session_key: v.draftKey });
    if (!error) return true;
    if (await upgradeDraft()) return true;
  }
  const { error } = await drafts().insert({ ...row, session_key: v.checkoutKey });
  if (!error) return true;
  // A parallel submit of the same checkout saved it first: that one record is the right outcome.
  if (error.code === "23505") {
    const { data } = await admin.from("checkout_drafts").select("id").eq("checkout_key", v.checkoutKey).maybeSingle();
    if (data) return true;
  }
  await noteProblem("order", "Save a checkout for review", error);
  return false;
}

/**
 * Saves what a shopper has typed so far, so staff can call them if they leave.
 * Only kept when there is a phone number or a name to act on.
 */
export async function saveDraft(raw: DraftInput) {
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) return;
  const v = parsed.data;
  const phoneDigits = (v.phone ?? "").replace(/\D/g, "");
  if (phoneDigits.length < 6 && !(v.name && v.name.length >= 2)) return;

  const admin = createSupabaseAdminClient();
  const { data: current } = await admin
    .from("checkout_drafts")
    .select("status")
    .eq("session_key", v.draftKey)
    .maybeSingle();
  if (current && current.status !== "open") return;
  // A save that lands after the order was placed must not reopen it as incomplete.
  const { data: placed } = await admin
    .from("orders")
    .select("id")
    .eq("attribution->>draft_key", v.draftKey)
    .limit(1)
    .maybeSingle();
  if (placed) return;

  let subtotal = 0;
  if (v.items.length) {
    const q = await getQuote(v.items);
    subtotal = q?.subtotal ?? 0;
  }
  const row = {
    source: v.source ?? "checkout",
    customer_name: v.name || null,
    phone: v.phone || null,
    email: v.email || null,
    division: v.division || null,
    district: v.district || null,
    area: v.area || null,
    address_line: v.address || null,
    note: v.note || null,
    items: v.items,
    subtotal,
    attribution: v.attribution ?? {},
  };
  // Only ever changes an open draft: the checkout may have been submitted while the total was being worked out.
  const { data: saved } = await admin
    .from("checkout_drafts")
    .update(row)
    .eq("session_key", v.draftKey)
    .eq("status", "open")
    .select("id");
  // A key that is already taken here belongs to a submitted checkout, which stays as it is.
  if (!saved?.length) await admin.from("checkout_drafts").insert({ ...row, session_key: v.draftKey });
}

/** The two delivery charges shown on the order page: Dhaka city, and everywhere else (the default zone). */
export async function deliveryFees(): Promise<{ inside: number; outside: number } | undefined> {
  const zones = await getDeliveryZones();
  const inside = zones.find((z) => z.code === "dhaka_city");
  const outside = zones.find((z) => z.code === "outside_dhaka");
  return inside && outside ? { inside: inside.base_fee, outside: outside.base_fee } : undefined;
}
