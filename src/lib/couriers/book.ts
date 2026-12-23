import "server-only";
import { noteProblem } from "@/lib/monitor";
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

const TERMINAL_SHIPMENT_STATUSES = new Set(["delivered", "partial_delivered", "cancelled", "returned", "return"]);

const SHIPMENT_STATUS_RANK: Record<string, number> = {
  booking: 0,
  unknown: 0,
  booked: 1,
  in_review: 2,
  pending: 2,
  hold: 3,
  picked_up: 4,
  in_transit: 5,
  out_for_delivery: 6,
  unknown_approval_pending: 7,
  delivered_approval_pending: 7,
  partial_delivered_approval_pending: 7,
  cancelled_approval_pending: 7,
  partial_delivered: 9,
  delivered: 10,
  cancelled: 10,
  returned: 10,
  return: 10,
};

/**
 * Decides whether an incoming courier status should replace the shipment's current status.
 * Protects against out-of-order webhooks, terminal status regressions, and overwriting failed bookings.
 */
export function shouldApplyShipmentStatus(
  currentStatus: string,
  nextStatus: string,
  currentSyncedAt?: string | null,
  nextOccurredAt?: string | null,
): boolean {
  const cur = currentStatus.trim().toLowerCase();
  const next = nextStatus.trim().toLowerCase();
  if (!next) return false;
  if (cur === "failed") return false;
  if (cur === next) return true;
  if (next === "unknown" && cur && cur !== "unknown") return false;
  // Terminal statuses must never regress to non-terminal statuses.
  if (TERMINAL_SHIPMENT_STATUSES.has(cur) && !TERMINAL_SHIPMENT_STATUSES.has(next)) return false;
  const curRank = SHIPMENT_STATUS_RANK[cur] ?? 1;
  const nextRank = SHIPMENT_STATUS_RANK[next] ?? 1;
  // A parcel that already reached one end state does not flip to a different end state of equal weight.
  if (TERMINAL_SHIPMENT_STATUSES.has(cur) && TERMINAL_SHIPMENT_STATUSES.has(next) && nextRank <= curRank) return false;
  // Allow strict forward progression (e.g. in_review -> in_transit -> delivered) even if a poll
  // updated last_synced_at after the event was emitted on the courier side.
  if (nextRank > curRank) return true;
  const curMs = currentSyncedAt ? Date.parse(currentSyncedAt) : Number.NaN;
  const nextMs = nextOccurredAt ? Date.parse(nextOccurredAt) : Number.NaN;
  const hasBothTimes = Number.isFinite(curMs) && Number.isFinite(nextMs);
  // If both timestamps are known and the incoming event is strictly older, ignore it.
  if (hasBothTimes && nextMs < curMs) return false;
  // Avoid moving backwards among known non-terminal statuses unless the incoming event is newer.
  if (nextRank < curRank) {
    return hasBothTimes && nextMs > curMs;
  }
  return true;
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
    // Record the initial booking event. History must never fail a booking that Steadfast already accepted.
    try {
      // shipment_events has no staff insert policy (only the service role writes history).
      const admin = createSupabaseAdminClient();
      const initialStatus = String(update.status || "in_review");
      const bookedAt = new Date().toISOString();
      const initialEvent = {
        shipment_id: placeholder.id,
        status: initialStatus,
        description: `Booked with ${courierName[courier]}`,
        occurred_at: bookedAt,
        raw: update.raw ?? {},
      };
      const { error: evErr } = await admin.from("shipment_events").upsert(
        {
          ...initialEvent,
          event_key: courierEventKey(initialStatus, {
            source: "booking",
            consignment_id: update.consignment_id,
            status: initialStatus,
          }),
        },
        { onConflict: "shipment_id,event_key", ignoreDuplicates: true },
      );
      if (evErr) {
        await admin
          .from("shipment_events")
          .upsert(initialEvent, { onConflict: "shipment_id,status,occurred_at", ignoreDuplicates: true });
      }
    } catch {
      /* history is best effort */
    }
  } catch (e) {
    const message = e instanceof SteadfastError || e instanceof PathaoError ? e.message : "The courier booking failed.";
    await noteProblem("courier", `Book with ${courierName[courier]}`, message);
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
  meta?: { description?: string | null; occurredAt?: string | null; idempotencyKey?: string | null },
) {
  const admin = createSupabaseAdminClient();
  type ShipmentRow = {
    id: string;
    order_id: string;
    status: string;
    last_synced_at: string | null;
    orders: { status: OrderStatus } | null;
  };
  let shipment: ShipmentRow | null = null;
  const withSync = await admin
    .from("shipments")
    .select("id, order_id, status, last_synced_at, orders(status)")
    .eq("courier", courier)
    .eq("consignment_id", consignmentId)
    .maybeSingle();
  if (withSync.error) {
    const fallback = await admin
      .from("shipments")
      .select("id, order_id, status, orders(status)")
      .eq("courier", courier)
      .eq("consignment_id", consignmentId)
      .maybeSingle();
    // A failure that is not "column missing" must reach the caller so the courier retries the event.
    if (fallback.error) throw new Error(`shipment lookup failed: ${fallback.error.message}`);
    if (fallback.data) {
      shipment = {
        ...(fallback.data as unknown as Omit<ShipmentRow, "last_synced_at">),
        last_synced_at: null,
      };
    }
  } else {
    shipment = withSync.data as unknown as ShipmentRow | null;
  }
  if (!shipment) return { found: false as const, applied: false as const };

  const normalizedStatus = status.trim().toLowerCase();
  const nowIso = new Date().toISOString();
  const occurredAt = meta?.occurredAt || nowIso;
  // The courier's Idempotency-Key identifies one event across retries; otherwise hash the payload.
  const eventKey = meta?.idempotencyKey ? `idem:${meta.idempotencyKey}` : courierEventKey(normalizedStatus, raw);

  // The same delivery retried by the courier has the same key and is ignored, so history has one row.
  const event = {
    shipment_id: shipment.id,
    status: normalizedStatus,
    description: meta?.description || null,
    occurred_at: occurredAt,
    raw: raw ?? {},
  };
  const { error: eventError } = await admin
    .from("shipment_events")
    .upsert({ ...event, event_key: eventKey }, { onConflict: "shipment_id,event_key", ignoreDuplicates: true });
  // Before the dedupe migration is applied the column is missing; keep recording history the old way.
  // Any other failure means the event was not saved, so it is thrown for the caller to answer 5xx.
  if (eventError) {
    if (!isMissingColumn(eventError)) throw new Error(`shipment event not saved: ${eventError.message}`);
    const { error: legacyError } = await admin
      .from("shipment_events")
      .upsert(event, { onConflict: "shipment_id,status,occurred_at", ignoreDuplicates: true });
    if (legacyError) throw new Error(`shipment event not saved: ${legacyError.message}`);
  }

  const shouldApply = shouldApplyShipmentStatus(
    shipment.status,
    normalizedStatus,
    shipment.last_synced_at,
    meta?.occurredAt ?? null,
  );
  if (!shouldApply) {
    return { found: true as const, applied: false as const };
  }

  const synced = await admin
    .from("shipments")
    .update({ status: normalizedStatus, last_synced_at: nowIso })
    .eq("id", shipment.id);
  if (synced.error) {
    if (!isMissingColumn(synced.error)) throw new Error(`shipment not updated: ${synced.error.message}`);
    const plain = await admin.from("shipments").update({ status: normalizedStatus }).eq("id", shipment.id);
    if (plain.error) throw new Error(`shipment not updated: ${plain.error.message}`);
  }

  const target =
    courier === "steadfast" ? orderStatusForSteadfast(normalizedStatus) : orderStatusForPathao(normalizedStatus);
  const from = shipment.orders?.status;
  if (target && from && from !== target) {
    const path: OrderStatus[] = target === "delivered" ? ["out_for_delivery", "delivered"] : ["returned"];
    const walkError = await walkStatus(
      async (to) =>
        admin.rpc("set_order_status", {
          p_order_id: shipment.order_id,
          p_to: to,
          p_note: `${courierName[courier]}: ${normalizedStatus}`,
        }),
      from,
      path,
    );
    if (walkError) throw new Error(`order status not updated: ${walkError}`);
  }
  return { found: true as const, applied: true as const };
}

/** True when PostgREST/Postgres says a column is missing (a migration not applied yet). */
function isMissingColumn(error: { code?: string; message?: string }) {
  return error.code === "42703" || error.code === "PGRST204" || /column .* does not exist/i.test(error.message ?? "");
}

/**
 * Stores a courier tracking message (no status change) in the shipment's history.
 * Throws when it could not be saved so a webhook can answer 5xx and be retried.
 */
export async function recordCourierNote(
  courier: BookableCourier,
  consignmentId: string,
  raw: unknown,
  meta: { description: string | null; occurredAt?: string | null; idempotencyKey?: string | null },
) {
  const admin = createSupabaseAdminClient();
  const { data: shipment, error } = await admin
    .from("shipments")
    .select("id, status")
    .eq("courier", courier)
    .eq("consignment_id", consignmentId)
    .maybeSingle<{ id: string; status: string }>();
  if (error) throw new Error(`shipment lookup failed: ${error.message}`);
  if (!shipment) return { found: false as const };
  if (!meta.description) return { found: true as const };
  const key = meta.idempotencyKey ? `idem:${meta.idempotencyKey}` : courierEventKey(`note:${shipment.status}`, raw);
  const { error: saveError } = await admin.from("shipment_events").upsert(
    {
      shipment_id: shipment.id,
      status: shipment.status,
      description: meta.description,
      occurred_at: meta.occurredAt || new Date().toISOString(),
      raw: raw ?? {},
      event_key: key,
    },
    { onConflict: "shipment_id,event_key", ignoreDuplicates: true },
  );
  if (saveError) throw new Error(`shipment event not saved: ${saveError.message}`);
  return { found: true as const };
}
