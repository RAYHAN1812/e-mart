"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { getQuote, placeOrder } from "@/lib/checkout/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fraudCheckerTag } from "@/lib/admin/fraudchecker";
import { steadfastTag } from "@/lib/admin/risk-check";
import { within } from "@/lib/rate-limit";
import { getVerificationSettings, verifyCustomer } from "@/lib/checkout/verify-server";
import type { Verification } from "@/lib/checkout/verification";
import { formatBDT } from "@/lib/money";

export type DraftActionState = {
  ok?: string;
  error?: string;
  orderNumber?: string;
  /** Set when the total changed since the customer submitted: approving again with this total accepts it. */
  newTotal?: number;
};

const convertSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  phone: z.string(),
  division: z.string(),
  district: z.string(),
  area: z.string(),
  address: z.string(),
  note: z.string().optional(),
});

/**
 * Turns an incomplete order into a real COD order after staff confirm details on a call.
 * Prices and delivery are recalculated by the database at this moment.
 */
export async function convertDraft(_: DraftActionState, form: FormData): Promise<DraftActionState> {
  const ctx = await requirePermission("orders.write");
  const parsed = convertSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Details are not valid." };
  const v = parsed.data;
  if (!v.district || !v.area)
    return {
      error:
        "The customer did not choose a delivery area, so the delivery charge can't be set. Ask them to order again.",
    };
  const db = await createSupabaseServerClient();
  const { data: draft } = await db
    .from("checkout_drafts")
    .select("id, session_key, status, items, source, attribution")
    .eq("id", v.id)
    .maybeSingle<{
      id: string;
      session_key: string;
      status: string;
      items: { variant_id: string; quantity: number; landing?: string; pack?: string }[];
      source: string;
      attribution: Record<string, string>;
    }>();
  if (!draft) return { error: "Draft not found." };
  if (draft.status !== "open") return { error: "This was already closed." };
  if (!draft.items.length) return { error: "It has no products. Ask the customer to order again." };

  const quote = await getQuote(draft.items, v.district, v.area);
  if (!quote || quote.errors.length)
    return { error: "There's a problem with the products or stock. Check the products." };

  const result = await placeOrder(
    {
      checkoutKey: draft.session_key,
      draftKey: draft.session_key,
      name: v.name,
      phone: v.phone,
      division: v.division,
      district: v.district,
      area: v.area,
      address: v.address,
      note: v.note,
      payment: "cod",
      items: draft.items,
      expectedTotal: quote.total,
      source: `recovered:${draft.source}`,
      attribution: { ...(draft.attribution ?? {}), recovered_by: ctx.userId },
    },
    null,
    // Staff have already spoken to the customer, so the automatic check must not hold this order again.
    { skipVerification: true },
  );
  if (!result.ok) return { error: result.error };
  await db.from("checkout_drafts").update({ status: "recovered", handled_by: ctx.userId }).eq("id", draft.id);
  revalidatePath("/admin/incomplete-orders");
  return { ok: `Order ${result.number} created.`, orderNumber: result.number };
}

const updateSchema = z.object({
  id: z.string().uuid(),
  intent: z.enum(["dismiss", "reopen", "note"]),
  staffNote: z.string().trim().max(1000).optional(),
});

export async function updateDraft(_: DraftActionState, form: FormData): Promise<DraftActionState> {
  const ctx = await requirePermission("orders.write");
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Details are not valid." };
  const { id, intent, staffNote } = parsed.data;
  const db = await createSupabaseServerClient();
  const patch: Record<string, unknown> = { handled_by: ctx.userId };
  if (intent === "dismiss") patch.status = "dismissed";
  if (intent === "reopen") patch.status = "open";
  if (staffNote !== undefined) patch.staff_note = staffNote || null;
  let query = db.from("checkout_drafts").update(patch).eq("id", id);
  // Only an open entry can be dismissed and only a dismissed one reopened. Checkouts held for review, approved,
  // rejected or already ordered have their own actions, so a crafted request can't move them back to "open".
  if (intent === "dismiss") query = query.eq("status", "open");
  if (intent === "reopen") query = query.eq("status", "dismissed");
  const { data, error } = await query.select("id");
  if (error) return { error: "Couldn't save." };
  if (!data?.length) return { error: "It has changed since you opened it. Refresh the page." };
  revalidatePath("/admin/incomplete-orders");
  revalidatePath(`/admin/incomplete-orders/${id}`);
  return { ok: intent === "dismiss" ? "Dismissed." : intent === "reopen" ? "Reopened." : "Note saved." };
}

/** Permanently deletes one incomplete order (checkout draft). Real orders and customers are never touched. */
export async function deleteDraft(id: string): Promise<{ ok?: string; error?: string }> {
  await requirePermission("orders.write");
  if (!/^[0-9a-f-]{36}$/i.test(id)) return { error: "Unknown incomplete order." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("checkout_drafts").delete().eq("id", id).select("id");
  if (error) return { error: "Couldn't delete it." };
  if (!data?.length) return { error: "It was already deleted, or you don't have permission." };
  revalidatePath("/admin/incomplete-orders");
  return { ok: "Deleted." };
}

type HeldRow = {
  id: string;
  session_key: string;
  checkout_key: string | null;
  status: string;
  customer_name: string | null;
  phone: string | null;
  email: string | null;
  division: string | null;
  district: string | null;
  area: string | null;
  address_line: string | null;
  note: string | null;
  items: { variant_id: string; quantity: number }[];
  source: string;
  attribution: Record<string, string>;
  payment_method: string | null;
  coupon_code: string | null;
  expected_total: number | null;
  verification: Verification | null;
};

const idOk = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

/**
 * Approves a held checkout and creates the normal order from exactly what the customer submitted. The claim below
 * changes the status only if it is still "held", so two staff clicking at once cannot both go on; the checkout key
 * also makes the order itself idempotent. If the order can't be created the claim is released. An approval that was cut
 * off before it finished (approved, but no order linked after 2 minutes) can be run again and returns the same order.
 * Prices and delivery are recalculated now by the database. If the total is no longer what the customer agreed to,
 * nothing is created until staff confirm the new total. No courier is booked here.
 */
export async function approveHeld(id: string, acceptTotal?: number): Promise<DraftActionState> {
  const ctx = await requirePermission("orders.write");
  if (!idOk(id)) return { error: "Unknown incomplete order." };
  const db = await createSupabaseServerClient();
  const claim = { status: "approved", handled_by: ctx.userId, reviewed_at: new Date().toISOString() };
  let { data: d } = await db
    .from("checkout_drafts")
    .update(claim)
    .eq("id", id)
    .eq("status", "held")
    .select("*")
    .maybeSingle<HeldRow>();
  if (!d) {
    const cutOff = new Date(Date.now() - 2 * 60_000).toISOString();
    ({ data: d } = await db
      .from("checkout_drafts")
      .update(claim)
      .eq("id", id)
      .eq("status", "approved")
      .is("order_id", null)
      .lt("reviewed_at", cutOff)
      .select("*")
      .maybeSingle<HeldRow>());
  }
  if (!d) return { error: "It was already reviewed, or it isn't waiting for review." };
  const release = () =>
    db
      .from("checkout_drafts")
      .update({ status: "held", reviewed_at: null })
      .eq("id", id)
      .eq("status", "approved")
      .is("order_id", null);
  if (!d.items?.length || !d.district || !d.area) {
    await release();
    return { error: "The submission is missing products or a delivery area." };
  }
  const quote = await getQuote(d.items, d.district, d.area, d.coupon_code ?? undefined);
  if (!quote || quote.errors.length) {
    await release();
    return { error: "There's a problem with the products or stock now. Check the products." };
  }
  if (d.expected_total != null && quote.total !== d.expected_total && quote.total !== acceptTotal) {
    await release();
    return {
      error: `The total is now ${formatBDT(quote.total)}, but the customer submitted ${formatBDT(d.expected_total)}. Agree the new total with the customer first.`,
      newTotal: quote.total,
    };
  }
  const result = await placeOrder(
    {
      checkoutKey: d.checkout_key ?? d.session_key,
      draftKey: d.session_key,
      name: d.customer_name ?? "",
      phone: d.phone ?? "",
      email: d.email ?? undefined,
      division: d.division ?? "",
      district: d.district,
      area: d.area,
      address: d.address_line ?? "",
      note: d.note ?? undefined,
      coupon: d.coupon_code ?? undefined,
      payment: (d.payment_method ?? "cod") as "cod",
      items: d.items,
      expectedTotal: quote.total,
      source: d.source,
      attribution: { ...(d.attribution ?? {}), approved_by: ctx.userId },
    },
    null,
    { skipVerification: true, verification: d.verification ?? undefined },
  );
  if (!result.ok) {
    await release();
    return { error: result.error };
  }
  const { data: order } = await db.from("orders").select("id").eq("number", result.number).maybeSingle();
  await db
    .from("checkout_drafts")
    .update({ order_id: order?.id ?? null })
    .eq("id", id);
  revalidatePath("/admin/incomplete-orders");
  revalidatePath(`/admin/incomplete-orders/${id}`);
  revalidatePath("/admin/orders");
  return { ok: `Order ${result.number} created.`, orderNumber: result.number };
}

/** Rejects a held checkout. The record stays in the list as history until someone deletes it. */
export async function rejectHeld(id: string): Promise<DraftActionState> {
  const ctx = await requirePermission("orders.write");
  if (!idOk(id)) return { error: "Unknown incomplete order." };
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("checkout_drafts")
    .update({ status: "rejected", handled_by: ctx.userId, reviewed_at: new Date().toISOString() })
    .eq("id", id)
    .eq("status", "held")
    .select("id");
  if (!data?.length) return { error: "It was already reviewed, or it isn't waiting for review." };
  revalidatePath("/admin/incomplete-orders");
  revalidatePath(`/admin/incomplete-orders/${id}`);
  return { ok: "Rejected. The record is kept." };
}

/** Looks the number up again (bypassing the 6-hour saved answer) and keeps the new result with the record. */
export async function recheckHeld(id: string): Promise<DraftActionState> {
  const ctx = await requirePermission("orders.write");
  if (!idOk(id)) return { error: "Unknown incomplete order." };
  if (!(await within("verification_recheck", ctx.userId))) return { error: "Too many rechecks. Try again in a while." };
  const db = await createSupabaseServerClient();
  const { data: d } = await db
    .from("checkout_drafts")
    .select("phone, status")
    .eq("id", id)
    .maybeSingle<{ phone: string | null; status: string }>();
  if (!d || d.status !== "held" || !d.phone) return { error: "It isn't waiting for review." };
  updateTag(steadfastTag(d.phone));
  updateTag(fraudCheckerTag(d.phone));
  const verification = await verifyCustomer(d.phone, await getVerificationSettings());
  const { error } = await db
    .from("checkout_drafts")
    .update({ verification, hold_reason: verification.reasons.join(" ").slice(0, 600) })
    .eq("id", id)
    .eq("status", "held");
  if (error) return { error: "Couldn't save the new result." };
  revalidatePath(`/admin/incomplete-orders/${id}`);
  return {
    ok:
      verification.decision === "pass"
        ? "Rechecked: it now passes the rules. You can approve it."
        : "Rechecked: it still needs your decision.",
  };
}

const commentSchema = z.object({
  id: z.string().uuid(),
  body: z.string().trim().min(1, "Write a comment first.").max(2000),
});

/** Adds an internal comment (author and time are kept). Customers never see it. */
export async function addDraftComment(_: DraftActionState, form: FormData): Promise<DraftActionState> {
  const ctx = await requirePermission("orders.write");
  const parsed = commentSchema.safeParse({ id: form.get("id"), body: form.get("body") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Details are not valid." };
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("checkout_draft_comments")
    .insert({ draft_id: parsed.data.id, author_id: ctx.userId, body: parsed.data.body });
  if (error) return { error: "Couldn't save the comment. Apply the latest database update if this keeps happening." };
  revalidatePath(`/admin/incomplete-orders/${parsed.data.id}`);
  return { ok: "Comment added." };
}
