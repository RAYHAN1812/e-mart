"use server";
import { parseOrderNumber } from "@/lib/order-number";
import { within, clientIp, tooMany } from "@/lib/rate-limit";
import { z } from "zod";
import type { OrderStatus } from "@/lib/order-status";
import { serverEnv } from "@/lib/env.server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type TrackedOrder = {
  number: string;
  status: OrderStatus;
  placed_at: string;
  payment_method: string;
  payment_status: string;
  grand_total: number;
  delivery_window: [number | null, number | null];
  history: { status: OrderStatus; at: string }[] | null;
  shipments: { courier: string; tracking_code: string | null; tracking_url: string | null; status: string }[] | null;
};
export type TrackState = { order?: TrackedOrder; error?: string; values?: { number: string; phone: string } };

const schema = z.object({
  number: z.string().transform(parseOrderNumber).pipe(z.string().min(5, "Enter your order number").max(32)),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
    .pipe(z.string().regex(/^01[3-9]\d{8}$/, "Enter the 11-digit mobile number used for the order")),
});

/** Looks up an order by number and phone. Both must match, so order numbers alone reveal nothing. */
export async function trackOrder(_: TrackState, form: FormData): Promise<TrackState> {
  const values = { number: String(form.get("number") ?? ""), phone: String(form.get("phone") ?? "") };
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values };
  // Order numbers count up, so someone who knows a phone number could try them all; these limits stop that.
  const allowed = await Promise.all([
    within("track-ip", await clientIp()),
    within("track-phone", parsed.data.phone),
    within("track-order", parsed.data.number),
  ]);
  if (allowed.includes(false)) return { error: tooMany, values };
  // Runs with the server key: the public API can't call track_order, so the rate limit above holds.
  if (!serverEnv.SUPABASE_SECRET_KEY) return { error: "Order tracking is not available yet.", values };
  const db = createSupabaseAdminClient();
  const { data, error } = await db.rpc("track_order", { p_number: parsed.data.number, p_phone: parsed.data.phone });
  if (error) return { error: "We couldn't check that order right now. Please try again.", values };
  if (!data) return { error: "No order matches that number and phone. Check both and try again.", values };
  return { order: data as TrackedOrder, values };
}
