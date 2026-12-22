import "server-only";
import { getBrand } from "@/lib/brand/get-brand";
import { amountToCollect } from "@/lib/couriers/book";
import { courierName } from "@/lib/couriers/stats";
import { publicEnv } from "@/lib/env";
import { formatBDT } from "@/lib/money";
import { displayOrderNumber } from "@/lib/order-number";
import type { OrderStatus } from "@/lib/order-status";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fillMessage, messageFor, MESSAGES_KEY, parseMessages, type MessageKind } from "./templates";

export type OrderForMessage = {
  number: string;
  status: OrderStatus;
  customer_name: string;
  grand_total: number;
  payment_status: string;
  shipments: { courier: string; tracking_code: string | null; status: string; booked_at: string }[];
};

export type OrderMessage = { kind: MessageKind; on: boolean; text: string };

/** The message that fits this order now, with its details filled in, or null when its status has none. */
export async function orderMessage(o: OrderForMessage): Promise<OrderMessage | null> {
  const kind = messageFor[o.status];
  if (!kind) return null;
  // Staff who handle orders can't always read settings, so this one row is read by the server itself.
  const [brand, { data }] = await Promise.all([
    getBrand(),
    createSupabaseAdminClient().from("settings").select("value").eq("key", MESSAGES_KEY).maybeSingle(),
  ]);
  const parcel = o.shipments
    .filter((s) => !["booking", "failed", "cancelled"].includes(s.status))
    .sort((a, b) => b.booked_at.localeCompare(a.booked_at))[0];
  const open = kind !== "delivered" && kind !== "cancelled";
  const { on, text } = parseMessages(data?.value)[kind];
  return {
    kind,
    on,
    text: fillMessage(text, {
      name: o.customer_name.trim(),
      number: displayOrderNumber(o.number),
      total: formatBDT(o.grand_total),
      due: open && amountToCollect(o) ? formatBDT(amountToCollect(o)) : "",
      courier: parcel ? courierName(parcel.courier) : "",
      tracking_code: parcel?.tracking_code ?? "",
      tracking_url: trackingUrl(o.number),
      brand: brand.name,
      phone: brand.contact.phone,
    }),
  };
}

export const trackingUrl = (number: string) =>
  `${publicEnv.NEXT_PUBLIC_SITE_URL}/track-order?order=${encodeURIComponent(number)}`;

/** One message of a kind per order: the database refuses a second row with the same key. */
export const sentKey = (orderId: string, kind: MessageKind) => `order:${orderId}:${kind}`;

export type SentMessage = {
  id: string;
  subject: string | null;
  channel: string;
  recipient: string;
  sent_at: string;
  dedupe_key: string | null;
};

/** What this customer was already told about this order, newest first. Null when that can't be read. */
export async function sentMessages(orderId: string): Promise<SentMessage[] | null> {
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("notifications")
    .select("id, subject, channel, recipient, sent_at, dedupe_key")
    .eq("related_type", "order")
    .eq("related_id", orderId)
    .eq("status", "sent")
    .order("sent_at", { ascending: false })
    .limit(20);
  return error ? null : (data as SentMessage[]);
}
