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
  if (!parsed.success) return { error: "তথ্য ঠিক নেই।" };
  const v = parsed.data;
  const db = await createSupabaseServerClient();
  const { data: draft } = await db
    .from("checkout_drafts")
    .select("id, session_key, status, items, source, attribution")
    .eq("id", v.id)
    .maybeSingle<{
      id: string;
      session_key: string;
      status: string;
      items: { variant_id: string; quantity: number }[];
      source: string;
      attribution: Record<string, string>;
    }>();
  if (!draft) return { error: "খসড়াটি পাওয়া যায়নি।" };
  if (draft.status !== "open") return { error: "এটি আগেই বন্ধ করা হয়েছে।" };
  if (!draft.items.length) return { error: "এতে কোনো পণ্য নেই। গ্রাহককে দিয়ে নতুন করে অর্ডার করান।" };

  const quote = await getQuote(draft.items, v.district, v.area);
  if (!quote || quote.errors.length) return { error: "পণ্য বা স্টকে সমস্যা আছে। পণ্যগুলো দেখে নিন।" };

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
  return { ok: `অর্ডার ${result.number} তৈরি হয়েছে।`, orderNumber: result.number };
}

const updateSchema = z.object({
  id: z.string().uuid(),
  intent: z.enum(["dismiss", "reopen", "note"]),
  staffNote: z.string().trim().max(1000).optional(),
});

export async function updateDraft(_: DraftActionState, form: FormData): Promise<DraftActionState> {
  const ctx = await requirePermission("orders.write");
  const parsed = updateSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "তথ্য ঠিক নেই।" };
  const { id, intent, staffNote } = parsed.data;
  const db = await createSupabaseServerClient();
  const patch: Record<string, unknown> = { handled_by: ctx.userId };
  if (intent === "dismiss") patch.status = "dismissed";
  if (intent === "reopen") patch.status = "open";
  if (staffNote !== undefined) patch.staff_note = staffNote || null;
  const { error } = await db.from("checkout_drafts").update(patch).eq("id", id);
  if (error) return { error: "সংরক্ষণ করা যায়নি।" };
  revalidatePath("/admin/incomplete-orders");
  revalidatePath(`/admin/incomplete-orders/${id}`);
  return { ok: intent === "dismiss" ? "বাতিল করা হয়েছে।" : intent === "reopen" ? "আবার খোলা হয়েছে।" : "নোট সংরক্ষিত।" };
}
