"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { orderStatuses } from "@/lib/order-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionState = { ok?: string; error?: string };

const statusSchema = z
  .object({
    orderId: z.string().uuid(),
    number: z.string(),
    to: z.enum(orderStatuses),
    note: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.to !== "cancelled" || (v.note && v.note.length >= 3), {
    message: "Give a reason for cancelling",
    path: ["note"],
  });

/** Status changes go through set_order_status, which checks the allowed transitions and the permission again. */
export async function changeOrderStatus(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("orders.write");
  const parsed = statusSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { error } = await db.rpc("set_order_status", {
    p_order_id: parsed.data.orderId,
    p_to: parsed.data.to,
    p_note: parsed.data.note || null,
  });
  if (error)
    return {
      error: error.message.includes("transition")
        ? "That status change isn't allowed from the current status."
        : error.message,
    };
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  return { ok: "Status updated." };
}

const noteSchema = z.object({
  orderId: z.string().uuid(),
  number: z.string(),
  body: z.string().trim().min(1, "Write a note").max(4000),
});

export async function addOrderNote(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requirePermission("orders.read");
  const parsed = noteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("order_notes")
    .insert({ order_id: parsed.data.orderId, body: parsed.data.body, author_id: ctx.userId });
  if (error) return { error: "The note couldn't be saved." };
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  return { ok: "Note added." };
}
