"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { getQuote, placeOrder } from "@/lib/checkout/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type DraftActionState = { ok?: string; error?: string; orderNumber?: string };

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
      items: { variant_id: string; quantity: number; landing?: string }[];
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
  const { error } = await db.from("checkout_drafts").update(patch).eq("id", id);
  if (error) return { error: "Couldn't save." };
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
