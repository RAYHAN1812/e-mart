"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { whatsappLink } from "@/components/product/contact-buttons";
import { requirePermission } from "@/lib/auth/session";
import { orderMessage, sentKey, type OrderForMessage } from "@/lib/messages/server";
import { messageLabel, smsLink } from "@/lib/messages/templates";
import { noteProblem } from "@/lib/monitor";
import { HISTORY_PREFIX } from "@/lib/order-history";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const RELOAD = "Couldn't do that. Reload the page and try again.";
const appName = { whatsapp: "WhatsApp", sms: "SMS" } as const;

const openSchema = z.object({ orderId: z.uuid(), channel: z.enum(["whatsapp", "sms"]), again: z.boolean() });

/**
 * Writes down that the message for the order's present status is being sent, then gives the link that opens it with the
 * text ready. It is written first, so two people can't message the same customer about the same thing.
 */
export async function openMessage(input: z.input<typeof openSchema>): Promise<{ link: string } | { error: string }> {
  const ctx = await requirePermission("orders.write");
  const parsed = openSchema.safeParse(input);
  if (!parsed.success) return { error: RELOAD };
  const { orderId, channel, again } = parsed.data;
  const { data: o } = await (
    await createSupabaseServerClient()
  )
    .from("orders")
    .select(
      "number, status, customer_name, phone, grand_total, payment_status, shipments(courier, tracking_code, status, booked_at)",
    )
    .eq("id", orderId)
    .maybeSingle<OrderForMessage & { phone: string }>();
  if (!o) return { error: RELOAD };
  const m = await orderMessage(o);
  if (!m?.on || !m.text) return { error: "There is no message for this order at the moment. Reload the page." };

  const db = createSupabaseAdminClient();
  const key = sentKey(orderId, m.kind);
  if (again) {
    const { error } = await db.from("notifications").update({ dedupe_key: null }).eq("dedupe_key", key);
    if (error) return { error: RELOAD };
  }
  const { error } = await db.from("notifications").insert({
    channel,
    recipient: o.phone,
    subject: messageLabel[m.kind],
    body: m.text,
    status: "sent",
    provider: "staff",
    related_type: "order",
    related_id: orderId,
    dedupe_key: key,
    sent_at: new Date().toISOString(),
  });
  revalidatePath(`/admin/orders/${o.number}`);
  if (error?.code === "23505") return { error: "Someone already sent this message." };
  if (error) return { error: RELOAD };
  await history(orderId, ctx.userId, `Message "${messageLabel[m.kind]}" opened in ${appName[channel]}`);
  return { link: channel === "sms" ? smsLink(o.phone, m.text) : whatsappLink(o.phone, m.text)! };
}

/** For when the message was opened but not sent after all. It stays in the list of the order's history. */
export async function undoMessage(id: string): Promise<{ error?: string }> {
  const ctx = await requirePermission("orders.write");
  if (!z.uuid().safeParse(id).success) return { error: RELOAD };
  const { data, error } = await createSupabaseAdminClient()
    .from("notifications")
    .update({ status: "cancelled", dedupe_key: null })
    .eq("id", id)
    .eq("provider", "staff")
    .eq("related_type", "order")
    .eq("status", "sent")
    .select("related_id, subject")
    .maybeSingle<{ related_id: string; subject: string }>();
  if (error || !data) return { error: RELOAD };
  await history(data.related_id, ctx.userId, `Message "${data.subject}" was not sent`);
  revalidatePath("/admin/orders/[number]", "page");
  return {};
}

async function history(orderId: string, authorId: string, text: string) {
  const { error } = await createSupabaseAdminClient()
    .from("order_notes")
    .insert({ order_id: orderId, author_id: authorId, body: `${HISTORY_PREFIX}${text}.` });
  if (error) await noteProblem("order", "message history", error);
}
