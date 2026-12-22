import { getTrackingIds } from "@/lib/catalog/tracking-ids";
import "server-only";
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

export type PlaceResult =
  | { ok: true; number: string; token: string; total: number }
  | { ok: false; error: string; field?: string; quote?: Quote };

/** The one delivery and price calculation, used by cart, checkout and landing pages. */
export async function getQuote(
  items: { variant_id: string; quantity: number; landing?: string }[],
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
  if (error) return null;
  const quote = data as Quote;
  const ids = await getTrackingIds();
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

/**
 * Places an order. Prices, delivery and stock are decided by place_order in the database; this only
 * validates input. The same checkout key always returns the same order, so double submits are safe.
 */
export async function placeOrder(raw: CheckoutInput, userId: string | null): Promise<PlaceResult> {
  const parsed = checkoutSchema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return { ok: false, error: issue?.message ?? "তথ্য সঠিক নয়। আবার দেখুন।", field: String(issue?.path[0] ?? "") };
  }
  const v = parsed.data;
  const admin = createSupabaseAdminClient();

  const existing = await admin
    .from("orders")
    .select("number, tracking_token, grand_total")
    .eq("attribution->>checkout_key", v.checkoutKey)
    .maybeSingle();
  if (existing.data) {
    return {
      ok: true,
      number: existing.data.number,
      token: existing.data.tracking_token,
      total: existing.data.grand_total,
    };
  }

  const { methods, maxCod } = await paymentSettings();
  if (!methods[v.payment]) return { ok: false, error: quoteErrorText.method_unavailable, field: "payment" };
  if (v.payment === "cod" && v.expectedTotal > maxCod)
    return { ok: false, error: quoteErrorText.cod_limit, field: "payment" };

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
      const again = await admin
        .from("orders")
        .select("number, tracking_token, grand_total")
        .eq("attribution->>checkout_key", v.checkoutKey)
        .maybeSingle();
      if (again.data)
        return { ok: true, number: again.data.number, token: again.data.tracking_token, total: again.data.grand_total };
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
    console.error("place_order failed", error.code, error.message);
    return { ok: false, error: "অর্ডার সম্পন্ন করা যায়নি। একটু পরে আবার চেষ্টা করুন।" };
  }

  const r = data as { number: string; tracking_token: string; grand_total: number };
  return { ok: true, number: r.number, token: r.tracking_token, total: r.grand_total };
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
  await admin.from("checkout_drafts").upsert(
    {
      session_key: v.draftKey,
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
    },
    { onConflict: "session_key" },
  );
}

/** The two delivery charges shown on the order page: Dhaka city, and everywhere else (the default zone). */
export async function deliveryFees(): Promise<{ inside: number; outside: number } | undefined> {
  const zones = await getDeliveryZones();
  const inside = zones.find((z) => z.code === "dhaka_city");
  const outside = zones.find((z) => z.code === "outside_dhaka");
  return inside && outside ? { inside: inside.base_fee, outside: outside.base_fee } : undefined;
}
