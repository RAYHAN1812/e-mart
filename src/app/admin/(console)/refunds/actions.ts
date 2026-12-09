"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  order_id: z.string().uuid(),
  amount: z.coerce.number().positive("টাকার পরিমাণ লিখুন"),
  reason: z.string().trim().min(3, "কারণ লিখুন").max(500),
});

export async function requestRefund(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requirePermission("orders.refund");
  const p = requestSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const amount = Math.round(p.data.amount * 100);
  const db = await createSupabaseServerClient();
  const [{ data: order }, { data: prior }] = await Promise.all([
    db.from("orders").select("number, grand_total").eq("id", p.data.order_id).single(),
    db.from("refunds").select("amount, status").eq("order_id", p.data.order_id),
  ]);
  if (!order) return { error: "অর্ডার পাওয়া যায়নি।" };
  const committed = (prior ?? []).filter((r) => r.status !== "failed").reduce((s, r) => s + Number(r.amount), 0);
  if (committed + amount > Number(order.grand_total)) return { error: "ফেরতের পরিমাণ অর্ডারের মোটের বেশি হয়ে যাচ্ছে।" };
  const { error } = await db.from("refunds").insert({
    order_id: p.data.order_id,
    amount,
    reason: p.data.reason,
    status: "requested",
    requested_by: ctx.userId,
  });
  if (error) return { error: "অনুরোধ সংরক্ষণ করা যায়নি।" };
  revalidatePath(`/admin/orders/${order.number}`);
  revalidatePath("/admin/refunds");
  return { ok: "ফেরতের অনুরোধ যোগ হয়েছে।" };
}

export async function completeRefund(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("orders.refund");
  const db = await createSupabaseServerClient();
  const { error } = await db.rpc("complete_refund", {
    p_refund: String(form.get("id") ?? ""),
    p_reference: String(form.get("reference") ?? ""),
  });
  if (error)
    return {
      error: error.message.includes("refund_exceeds_total") ? "মোট ফেরত অর্ডারের মূল্যের বেশি।" : "সম্পন্ন করা যায়নি।",
    };
  revalidatePath("/admin/refunds");
  return { ok: "টাকা ফেরত সম্পন্ন হিসেবে চিহ্নিত।" };
}

export async function failRefund(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("orders.refund");
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("refunds")
    .update({ status: "failed", processed_at: new Date().toISOString() })
    .eq("id", String(form.get("id") ?? ""))
    .in("status", ["requested", "processing"]);
  if (error) return { error: "হালনাগাদ করা যায়নি।" };
  revalidatePath("/admin/refunds");
  return { ok: "বাতিল করা হয়েছে।" };
}
