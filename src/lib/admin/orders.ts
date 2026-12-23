import "server-only";
import { z } from "zod";
import { orderStatuses, type OrderStatus } from "@/lib/order-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const paymentMethods = ["cod", "sslcommerz", "bkash", "nagad", "rocket"] as const;
export const paymentLabel: Record<string, string> = {
  cod: "Cash on delivery",
  sslcommerz: "Card or bank (SSLCommerz)",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
};

const filterSchema = z.object({
  status: z.enum(orderStatuses).optional().catch(undefined),
  method: z.enum(paymentMethods).optional().catch(undefined),
  q: z.string().trim().max(60).optional().catch(undefined),
  from: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  to: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type OrderFilters = z.infer<typeof filterSchema>;
export const parseOrderFilters = (sp: Record<string, string | string[] | undefined>) =>
  filterSchema.parse(
    Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined])),
  );

export type AdminOrderRow = {
  id: string;
  number: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: string;
  customer_name: string;
  phone: string;
  district: string;
  grand_total: number;
  placed_at: string;
};

export const PER_PAGE = 25;

export async function listOrders(f: OrderFilters) {
  const db = await createSupabaseServerClient();
  let q = db
    .from("orders")
    .select(
      "id, number, status, payment_method, payment_status, customer_name, phone, district, grand_total, placed_at",
      { count: "exact" },
    )
    .order("placed_at", { ascending: false })
    .range((f.page - 1) * PER_PAGE, f.page * PER_PAGE - 1);
  if (f.status) q = q.eq("status", f.status);
  if (f.method) q = q.eq("payment_method", f.method);
  if (f.from) q = q.gte("placed_at", `${f.from}T00:00:00+06:00`);
  if (f.to) q = q.lte("placed_at", `${f.to}T23:59:59.999+06:00`);
  if (f.q) {
    // Staff type an order number the way it is shown: #10001.
    const term = f.q
      .trim()
      .replace(/^#/, "")
      .replace(/[,()*%]/g, "");
    const phone = term.replace(/[\s-]/g, "").replace(/^\+?88/, "");
    const digits = /^\d{4,11}$/.test(phone) ? `,phone.ilike.%${phone}%` : "";
    q = q.or(`number.ilike.%${term}%,customer_name.ilike.%${term}%${digits}`);
  }
  const { data, count, error } = await q;
  return { rows: (data ?? []) as AdminOrderRow[], total: count ?? 0, error: error?.message };
}

export async function getStatusCounts() {
  const db = await createSupabaseServerClient();
  const counts = await Promise.all(
    orderStatuses.map(async (s) => {
      const { count } = await db.from("orders").select("id", { count: "exact", head: true }).eq("status", s);
      return [s, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(counts) as Record<OrderStatus, number>;
}

export async function getAdminOrder(number: string) {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("orders")
    .select(
      `*, items:order_items(id, product_id, variant_id, product_name, variant_title, sku, image_path, unit_price, quantity, line_total, discount_allocated, free_delivery),
       history:order_status_history(id, from_status, to_status, note, created_at, actor_id),
       notes:order_notes(id, body, created_at, author_id),
       payments(id, provider, amount, status, provider_payment_id, validated_at, created_at),
       shipments(id, courier, consignment_id, tracking_code, tracking_url, status, cod_amount, booked_at),
       customer:customers(id, full_name, phone, email, order_count, delivered_count, total_spent, is_blocked)`,
    )
    .eq("number", number.toUpperCase())
    .maybeSingle()
    .throwOnError();
  if (!data) return data;
  // Read separately so an order page still opens if the sync/error columns aren't in the database yet.
  const { data: extra } = await db
    .from("shipments")
    .select("id, last_synced_at, booking_error")
    .eq("order_id", data.id);
  const byId = new Map((extra ?? []).map((r) => [r.id, r]));
  const shipmentIds = (data.shipments as { id: string }[]).map((s) => s.id);
  const eventsByShipment = new Map<
    string,
    { id: number; status: string; description: string | null; occurred_at: string }[]
  >();
  if (shipmentIds.length) {
    const { data: evRows } = await db
      .from("shipment_events")
      .select("id, shipment_id, status, description, occurred_at")
      .in("shipment_id", shipmentIds)
      .order("occurred_at", { ascending: false })
      .limit(50);
    for (const ev of evRows ?? []) {
      const sid = ev.shipment_id as string;
      const list = eventsByShipment.get(sid) ?? [];
      list.push({
        id: ev.id as number,
        status: ev.status as string,
        description: (ev.description as string | null) ?? null,
        occurred_at: ev.occurred_at as string,
      });
      eventsByShipment.set(sid, list);
    }
  }
  return {
    ...data,
    shipments: (data.shipments as { id: string }[]).map((s) => ({
      ...s,
      last_synced_at: byId.get(s.id)?.last_synced_at ?? null,
      booking_error: byId.get(s.id)?.booking_error ?? null,
      events: eventsByShipment.get(s.id) ?? [],
    })),
  };
}

export const paymentStatusLabel: Record<string, string> = {
  unpaid: "Unpaid",
  pending: "Pending",
  paid: "Paid",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
  failed: "Failed",
  initiated: "Started",
  validated: "Verified",
  cancelled: "Cancelled",
};

export const shipmentStatusLabel: Record<string, string> = {
  booking: "Booking",
  booked: "Booked",
  picked_up: "Picked up",
  in_transit: "In transit",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  partial_delivered: "Partially delivered",
  returned: "Returned",
  cancelled: "Cancelled",
  failed: "Failed",
  hold: "On hold",
  in_review: "Verifying",
  pending: "Pending",
  delivered_approval_pending: "Delivery awaiting approval",
  partial_delivered_approval_pending: "Partial delivery awaiting approval",
  cancelled_approval_pending: "Cancellation awaiting approval",
  unknown_approval_pending: "Awaiting approval",
  unknown: "Unknown",
};
