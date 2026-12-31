import type { z } from "zod";
import { getTrackingIds, getTrackingNames } from "@/lib/catalog/tracking-ids";
import "server-only";
import { getSiteContent, slotText } from "@/lib/content/get";
import { slotCss } from "@/lib/content/slots";
import { noteProblem } from "@/lib/monitor";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { getDeliveryZones } from "@/lib/catalog/queries";
import { checkoutSchema, couponErrorText, draftSchema, quoteErrorText, type CheckoutInput } from "./schema";
import type { DeliveryFees, Quote, TermsText } from "./types";
import { getVerificationSettings, verifyCustomer } from "./verify-server";
import type { Verification } from "./verification";

export type PlaceResult =
  | { ok: true; number: string; token: string; total: number }
  /** Held for staff review. The text is generic on purpose: shoppers never see any verification detail. */
  | { ok: false; pending: true; error: string }
  | { ok: false; pending?: undefined; error: string; field?: string; quote?: Quote };

export const PENDING_MESSAGE = "আপনার অর্ডারের অনুরোধ গ্রহণ করা হয়েছে। আমাদের প্রতিনিধি শীঘ্রই আপনার সাথে যোগাযোগ করবেন।";
const NOT_PLACED = "অর্ডার সম্পন্ন করা যায়নি। একটু পরে আবার চেষ্টা করুন।";

const isDhaka = (district: string) => district.trim().toLowerCase() === "dhaka";

/** The line under the order button as the owner wrote it in Settings. An empty text shows nothing. */
export async function checkoutTerms(): Promise<TermsText> {
  const doc = await getSiteContent();
  return { text: slotText(doc, "checkout.terms") ?? "", css: slotCss("checkout.terms", doc["checkout.terms"]) };
}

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
  // With "inside Dhaka" switched off, a Dhaka address would fall back to the charge for the rest of the country.
  if (isDhaka(district) && quote.zone?.code === "outside_dhaka") {
    Object.assign(quote, { zone: null, total: quote.total - quote.delivery_fee, delivery_fee: 0 });
    quote.errors = [...(quote.errors ?? []), { code: "no_delivery_zone" }];
  }
  // A place was chosen, but nobody delivers there now: not the same as "choose your area".
  if (district) for (const e of quote.errors ?? []) if (e.code === "no_delivery_zone") e.code = "area_closed";
  // Only for ads: without them the uuid is sent, with no category or brand, and the total still shows.
  const [ids, names] = await Promise.all([getTrackingIds().catch(() => null), getTrackingNames().catch(() => null)]);
  for (const l of quote.lines ?? []) Object.assign(l, { tracking_id: ids?.[l.product_id], ...names?.[l.product_id] });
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

/** The landing page behind a checkout, kept by id because staff can change its address later. */
async function landingPageOf(
  admin: ReturnType<typeof createSupabaseAdminClient>,
  source: string | undefined,
): Promise<{ landing_page_id?: string }> {
  if (!source?.startsWith("landing:")) return {};
  const { data } = await admin.from("landing_pages").select("id").eq("slug", source.slice(8)).maybeSingle();
  return data ? { landing_page_id: data.id as string } : {};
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

  // Read fresh: an area the shop has just switched off must not take one more order.
  if (isDhaka(v.district)) {
    const { data: city } = await admin
      .from("delivery_zones")
      .select("is_active")
      .eq("code", "dhaka_city")
      .maybeSingle();
    if (city && !city.is_active) return { ok: false, error: quoteErrorText.area_closed, field: "district" };
  }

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
  Object.assign(attribution, await landingPageOf(admin, v.source));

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
      if (code === "no_delivery_zone") code = "area_closed";
      return { ok: false, error: quoteErrorText[code] ?? quoteErrorText.unavailable, quote };
    }
    for (const k of ["invalid_phone", "invalid_name", "invalid_address"]) {
      if (error.message.includes(k)) return { ok: false, error: quoteErrorText[k] };
    }
    if (error.message.includes("customer_blocked"))
      return { ok: false, error: "এই নম্বর থেকে অর্ডার নেওয়া যাচ্ছে না। অনুগ্রহ করে আমাদের সাথে যোগাযোগ করুন।" };
    await noteProblem("order", "Place an order", error);
    return { ok: false, error: NOT_PLACED };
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
    attribution: { ...(v.attribution ?? {}), ...(await landingPageOf(admin, v.source)) },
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
 * Saves what a shopper has typed so far, so staff can call them if they leave. One record per checkout, updated as they
 * type. Any one detail is enough; the preselected delivery area alone is not, because nobody typed it.
 * Returns false when the request makes no sense, so nothing was saved. Throws when the database can't be reached.
 */
export async function saveDraft(raw: unknown): Promise<boolean> {
  const parsed = draftSchema.safeParse(raw);
  if (!parsed.success) return false;
  const v = parsed.data;
  if (![v.name, v.phone, v.email, v.address, v.note].some(Boolean)) return true;

  const admin = createSupabaseAdminClient();
  const drafts = () => admin.from("checkout_drafts");
  const { data: current } = await drafts().select("status").eq("session_key", v.draftKey).maybeSingle().throwOnError();
  if (current && current.status !== "open") return true;
  const placedOrder = async () => {
    const { data } = await admin
      .from("orders")
      .select("id")
      .eq("attribution->>draft_key", v.draftKey)
      .limit(1)
      .maybeSingle()
      .throwOnError();
    return data;
  };
  // A save that lands after the order was placed must not reopen it as incomplete.
  if (await placedOrder()) return true;

  // Prices as the customer sees them now. The typed details are kept even when they can't be worked out.
  const quote = v.items.length ? await getQuote(v.items, v.district ?? "", v.area ?? "").catch(() => null) : null;
  const at = v.at ?? Date.now();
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
    subtotal: quote?.subtotal ?? 0,
    quote,
    attribution: { ...(v.attribution ?? {}), ...(await landingPageOf(admin, v.source)), _at: String(at) },
  };
  // Only ever changes an open draft: the checkout may have been submitted while the total was being worked out.
  // Two saves can cross on the way, so an older one never replaces a newer one.
  const update = () =>
    drafts()
      .update(row)
      .eq("session_key", v.draftKey)
      .eq("status", "open")
      .or(`attribution->>_at.is.null,attribution->>_at.lte.${at}`)
      // The database interface looks for the column of that rule in what is returned, too.
      .select("id, attribution")
      .throwOnError();
  if ((await update()).data?.length) return true;
  const { data: added, error } = await drafts()
    .insert({ ...row, session_key: v.draftKey })
    .select("id")
    .maybeSingle();
  if (error?.code === "23505") {
    // The first save of this checkout arrived at the same moment, or the checkout was submitted meanwhile.
    await update();
    return true;
  }
  if (error) throw error;
  // The order may have been placed between the check above and this first save.
  const order = await placedOrder();
  if (order && added)
    await drafts().update({ status: "converted", order_id: order.id }).eq("id", added.id).eq("status", "open");
  return true;
}

/**
 * A checkout from a browser that may not order again yet. No order is placed: what was typed stays an incomplete order
 * for staff, and the shopper gets the same answer as any checkout received for review, never the reason.
 */
export async function receiveAsIncomplete(input: CheckoutInput): Promise<PlaceResult> {
  try {
    const admin = createSupabaseAdminClient();
    // An earlier order may already have closed this form's own entry (another tab): then this one gets a new entry.
    const { data: entry } = input.draftKey
      ? await admin
          .from("checkout_drafts")
          .select("status")
          .eq("session_key", input.draftKey)
          .maybeSingle()
          .throwOnError()
      : { data: null };
    const { data: ordered } = input.draftKey
      ? await admin.from("orders").select("id").eq("attribution->>draft_key", input.draftKey).limit(1).throwOnError()
      : { data: [] };
    const usable = input.draftKey && !ordered?.length && (!entry || ["open", "held"].includes(entry.status));
    const draftKey = usable ? input.draftKey : input.checkoutKey;
    if (await saveDraft({ ...input, draftKey, at: Date.now() }))
      return { ok: false, pending: true, error: PENDING_MESSAGE };
  } catch (e) {
    await noteProblem("order", "Save an incomplete order", e);
  }
  // Nothing was saved, so it must not be called received.
  return { ok: false, error: NOT_PLACED };
}

/**
 * The two delivery areas of the order form, with the names and charges staff set: Dhaka city, and everywhere else (the
 * default zone). `null` is an area the shop doesn't deliver to now.
 */
export async function deliveryFees(): Promise<DeliveryFees | undefined> {
  const zones = await getDeliveryZones();
  const inside = zones.find((z) => z.code === "dhaka_city");
  const outside = zones.find((z) => z.code === "outside_dhaka");
  if (!inside && !outside) return undefined;
  return {
    inside: inside?.base_fee ?? null,
    outside: outside?.base_fee ?? null,
    insideName: areaName(inside?.name, "Inside Dhaka city", "ঢাকার ভিতরে"),
    outsideName: areaName(outside?.name, "Outside Dhaka", "ঢাকার বাইরে"),
  };
}

/** The name staff gave an area; the standard Bangla one while it still has its first name. */
const areaName = (name: string | undefined, first: string, bn: string) => (!name || name === first ? bn : name);
