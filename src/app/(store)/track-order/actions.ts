"use server";
import { z } from "zod";
import type { OrderStatus } from "@/lib/order-status";
import { createSupabasePublicClient } from "@/lib/supabase/public";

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
  number: z.string().trim().min(6, "অর্ডার নম্বর দিন").max(32),
  phone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
    .pipe(z.string().regex(/^01[3-9]\d{8}$/, "অর্ডারে দেওয়া ১১ সংখ্যার মোবাইল নম্বর দিন")),
});

/** Looks up an order by number and phone. Both must match, so order numbers alone reveal nothing. */
export async function trackOrder(_: TrackState, form: FormData): Promise<TrackState> {
  const values = { number: String(form.get("number") ?? ""), phone: String(form.get("phone") ?? "") };
  const parsed = schema.safeParse(values);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values };
  const db = createSupabasePublicClient();
  if (!db) return { error: "অর্ডার ট্র্যাকিং এখনো চালু হয়নি।", values };
  const { data, error } = await db.rpc("track_order", { p_number: parsed.data.number, p_phone: parsed.data.phone });
  if (error) return { error: "এই মুহূর্তে অর্ডারটি দেখা যাচ্ছে না। আবার চেষ্টা করুন।", values };
  if (!data) return { error: "এই নম্বর ও ফোনে কোনো অর্ডার পাওয়া যায়নি। দুটোই মিলিয়ে আবার চেষ্টা করুন।", values };
  return { order: data as TrackedOrder, values };
}
