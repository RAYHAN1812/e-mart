import "server-only";
import { canTransition, type OrderStatus } from "@/lib/order-status";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { courierEventKey } from "./event-key";
import { createPathaoOrder, orderStatusForPathao, PathaoError, pathaoTrackingUrl } from "./pathao";
import { createSteadfastOrder, orderStatusForSteadfast, SteadfastError, steadfastTrackingUrl } from "./steadfast";

export const bookableCouriers = ["steadfast", "pathao"] as const;
export type BookableCourier = (typeof bookableCouriers)[number];
export const courierName: Record<string, string> = {
  steadfast: "Steadfast",
  pathao: "Pathao",
  redx: "RedX",
  manual: "Own delivery",
};

const bookableFrom: OrderStatus[] = ["confirmed", "processing", "packed"];

type OrderForBooking = {
  id: string;
  number: string;
  status: OrderStatus;
  payment_status: string;
  customer_name: string;
  phone: string;
  division: string;
  district: string;
  area: string;
  address_line: string;
  customer_note: string | null;
  grand_total: number;
  order_items: { product_name: string; quantity: number }[];
};

/** What the rider collects: nothing when the order is already paid online. */
export const amountToCollect = (o: Pick<OrderForBooking, "payment_status" | "grand_total">) =>
  o.payment_status === "paid" ? 0 : o.grand_total;

/** Steps an order forward one allowed transition at a time until it reaches the target. */
async function walkStatus(
  rpc: (to: OrderStatus) => Promise<{ error: { message: string } | null }>,
  from: OrderStatus,
  path: OrderStatus[],
) {
  let current = from;
  for (const next of path) {
    if (current === next) continue;
    if (!canTransition(current, next)) continue;
    const { error } = await rpc(next);
    if (error) return error.message;
    current = next;
  }
  return null;
}

/**
 * Books an order with a courier. The caller has already checked orders.write.
 * A placeholder row is written first; the unique index stops a second booking racing this one.
 */
export async function bookCourier(orderId: string, courier: BookableCourier): Promise<{ ok?: string; error?: string }> {
  const db = await createSupabaseServerClient();
  const { data: order } = await db
    .from("orders")
    .select(
      "id, number, status, payment_status, customer_name, phone, division, district, area, address_line, customer_note, grand_total, order_items(product_name, quantity)",
    )
    .eq("id", orderId)
    .maybeSingle<OrderForBooking>();
  if (!order) return { error: "Order not found." };
  if (!bookableFrom.includes(order.status))
    return { error: "Only confirmed, processing or packed orders can be booked with a courier." };

  const cod = amountToCollect(order);
  const { data: placeholder, error: holdError } = await db
    .from("shipments")
    .insert({ order_id: order.id, courier, status: "booking", cod_amount: cod })
    .select("id")
    .single();
  if (holdError || !placeholder) {
    return {
      error:
        holdError?.code === "23505" ? "This order is already booked with a courier." : "Couldn't start the booking.",
    };
  }

  const address = [order.address_line, order.area, order.district].filter(Boolean).join(", ");
  const items = order.order_items.map((i) => `${i.product_name} x${i.quantity}`).join(", ");
  const quantity = order.order_items.reduce((n, i) => n + i.quantity, 0);

  try {
    let update: Record<string, unknown>;
    if (courier === "steadfast") {
      const c = await createSteadfastOrder({
        invoice: order.number,
        name: order.customer_name,
        phone: order.phone,
        address,
        codPaisa: cod,
        note: order.customer_note ?? undefined,
        itemDescription: items,
      });
      update = {
        consignment_id: String(c.consignment_id),
        tracking_code: c.tracking_code,
        tracking_url: steadfastTrackingUrl(c.tracking_code),
        status: c.status || "in_review",
        last_synced_at: new Date().toISOString(),
        raw: c,
      };
    } else {
      const c = await createPathaoOrder({
        invoice: order.number,
        name: order.customer_name,
        phone: order.phone,
        address,
        codPaisa: cod,
        quantity,
        note: order.customer_note ?? undefined,
        itemDescription: items,
      });
      update = {
        consignment_id: c.consignment_id,
        tracking_code: c.consignment_id,
        tracking_url: pathaoTrackingUrl(c.consignment_id, order.phone),
        status: c.order_status || "pending",
        courier_charge: typeof c.delivery_fee === "number" ? Math.round(c.delivery_fee * 100) : null,
        last_synced_at: new Date().toISOString(),
        raw: c,
      };
    }
    const { error: saveError } = await db.from("shipments").update(update).eq("id", placeholder.id);
    if (saveError)
      return { error: `Booked with the courier (${update.consignment_id}) but couldn't save it. Note this ID.` };
  } catch (e) {
    const message = e instanceof SteadfastError || e instanceof PathaoError ? e.message : "The courier booking failed.";
    // Keep the failure on record. 'failed' rows are outside the one-live-booking index, so the order
    // can be booked again; if the new column isn't there yet, fall back to removing the placeholder.
    const { error: markError } = await db
      .from("shipments")
      .update({ status: "failed", booking_error: message.slice(0, 500) })
      .eq("id", placeholder.id);
    if (markError) {
      const { error: cleanupError } = await db.from("shipments").delete().eq("id", placeholder.id);
      if (cleanupError)
        return { error: `${message} The booking row couldn't be cleared; ask a developer before retrying.` };
    }
    // Status 0 (no answer) means the request may have been lost after Steadfast accepted it.
    const unsure = (e instanceof SteadfastError || e instanceof PathaoError) && e.status === 0;
    return {
      error: unsure
        ? `${message} Check ${courierName[courier]} for invoice ${order.number} before retrying, so it isn't booked twice.`
        : `${message} The order was not booked; you can retry.`,
    };
  }

  const statusError = await walkStatus(
    async (to) =>
      db.rpc("set_order_status", { p_order_id: order.id, p_to: to, p_note: `Booked with ${courierName[courier]}` }),
    order.status,
    ["processing", "packed", "shipped"],
  );
  return statusError
    ? { ok: `Booked with ${courierName[courier]}. Move the order to shipped by hand: ${statusError}` }
    : { ok: `Booked with ${courierName[courier]} and marked as shipped.` };
}

/**
 * Applies a delivery update from a courier webhook or a manual refresh. Runs with the service
 * client because webhooks have no signed-in user; callers must have verified the request.
 */
export async function applyCourierUpdate(
  courier: BookableCourier,
  consignmentId: string,
  status: string,
  raw: unknown,
) {
  const admin = createSupabaseAdminClient();
  const { data: shipment } = await admin
    .from("shipments")
    .select("id, order_id, status, orders(status)")
    .eq("courier", courier)
    .eq("consignment_id", consignmentId)
    .maybeSingle<{ id: string; order_id: string; status: string; orders: { status: OrderStatus } | null }>();
  if (!shipment) return { found: false as const };

  const occurredAt = new Date().toISOString();
  const synced = await admin.from("shipments").update({ status, last_synced_at: occurredAt }).eq("id", shipment.id);
  if (synced.error) await admin.from("shipments").update({ status }).eq("id", shipment.id);
  // The same delivery retried by the courier has the same key and is ignored, so history has one row.
  const event = { shipment_id: shipment.id, status, occurred_at: occurredAt, raw: raw ?? {} };
  const { error: eventError } = await admin
    .from("shipment_events")
    .upsert(
      { ...event, event_key: courierEventKey(status, raw) },
      { onConflict: "shipment_id,event_key", ignoreDuplicates: true },
    );
  // Before the dedupe migration is applied the column is missing; keep recording history the old way.
  if (eventError)
    await admin
      .from("shipment_events")
      .upsert(event, { onConflict: "shipment_id,status,occurred_at", ignoreDuplicates: true });

  const target = courier === "steadfast" ? orderStatusForSteadfast(status) : orderStatusForPathao(status);
  const from = shipment.orders?.status;
  if (target && from && from !== target) {
    const path: OrderStatus[] = target === "delivered" ? ["out_for_delivery", "delivered"] : ["returned"];
    await walkStatus(
      async (to) =>
        admin.rpc("set_order_status", {
          p_order_id: shipment.order_id,
          p_to: to,
          p_note: `${courierName[courier]}: ${status}`,
        }),
      from,
      path,
    );
  }
  return { found: true as const };
}
