import "server-only";
import { z } from "zod";
import type { BadgeTone } from "@/components/ui/badge";
import type { OrderStatus } from "@/lib/order-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const courierTabs = ["all", "pending", "confirmed", "in_transit", "delivered", "cancelled", "not_sent"] as const;
export type CourierTab = (typeof courierTabs)[number];

export const courierTabLabel: Record<CourierTab, string> = {
  all: "All",
  pending: "Pending",
  confirmed: "Confirmed",
  in_transit: "With courier",
  delivered: "Delivered",
  cancelled: "Cancelled",
  not_sent: "Not sent",
};

/** The status colour a shade darker, so small text on its own tint stays readable (WCAG 4.5:1). */
export const courierTabTone: Record<CourierTab, string> = {
  all: "bg-foreground text-background",
  pending: "bg-warning/15 text-[color-mix(in_srgb,var(--warning)_75%,black)] hover:bg-warning/25",
  confirmed: "bg-info/15 text-[color-mix(in_srgb,var(--info)_80%,black)] hover:bg-info/25",
  in_transit: "bg-primary/15 text-[color-mix(in_srgb,var(--primary)_80%,black)] hover:bg-primary/25",
  delivered: "bg-success/15 text-[color-mix(in_srgb,var(--success)_75%,black)] hover:bg-success/25",
  cancelled: "bg-destructive/15 text-[color-mix(in_srgb,var(--destructive)_80%,black)] hover:bg-destructive/25",
  not_sent: "bg-amber-500/15 text-amber-900 dark:text-amber-300 hover:bg-amber-500/25",
};

export const courierFilters = ["all", "steadfast", "pathao"] as const;
export type CourierFilter = (typeof courierFilters)[number];

const filterSchema = z.object({
  ctab: z.enum(courierTabs).catch("all"),
  courier: z.enum(courierFilters).catch("all"),
  q: z.string().trim().max(80).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});

export type CourierListFilters = z.infer<typeof filterSchema>;

export function parseCourierFilters(sp: Record<string, string | string[] | undefined>): CourierListFilters {
  return filterSchema.parse(
    Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined])),
  );
}

export const COURIER_PER_PAGE = 25;
export const BOOKABLE_ORDER_STATUSES: readonly OrderStatus[] = ["confirmed", "processing", "packed"];
export const NON_LIVE_SHIPMENT_STATUSES = ["failed", "booking", "cancelled", "returned", "return"] as const;
const TERMINAL_SHIPMENT_DONE = ["delivered", "partial_delivered"] as const;

export function shipmentStatusTone(status: string): BadgeTone {
  switch (status.toLowerCase()) {
    case "delivered":
    case "partial_delivered":
      return "success";
    case "in_review":
    case "pending":
    case "booked":
    case "picked_up":
    case "in_transit":
    case "out_for_delivery":
    case "delivered_approval_pending":
    case "partial_delivered_approval_pending":
    case "unknown_approval_pending":
      return "info";
    case "hold":
    case "booking":
      return "warning";
    case "failed":
    case "cancelled":
    case "cancelled_approval_pending":
      return "danger";
    default:
      return "neutral";
  }
}

export type CourierShipmentEvent = {
  id: number;
  shipment_id: string;
  status: string;
  description: string | null;
  occurred_at: string;
};

export type CourierShipmentInfo = {
  id: string;
  courier: string;
  consignment_id: string | null;
  tracking_code: string | null;
  tracking_url: string | null;
  status: string;
  cod_amount: number;
  booked_at: string;
  updated_at: string;
  last_synced_at: string | null;
  booking_error: string | null;
  events: CourierShipmentEvent[];
};

export type CourierManagementRow = {
  id: string;
  number: string;
  status: OrderStatus;
  payment_status: string;
  customer_name: string;
  phone: string;
  address: string;
  grand_total: number;
  cod_to_collect: number;
  placed_at: string;
  shipment: CourierShipmentInfo | null;
  is_live_shipment: boolean;
  can_book: boolean;
};

export type CourierTabCounts = Record<CourierTab, number>;

type RawOrder = {
  id: string;
  number: string;
  status: OrderStatus;
  payment_status: string;
  customer_name: string;
  phone: string;
  address_line: string;
  area: string;
  district: string;
  grand_total: number;
  placed_at: string;
  shipments: {
    id: string;
    courier: string;
    consignment_id: string | null;
    tracking_code: string | null;
    tracking_url: string | null;
    status: string;
    cod_amount: number;
    booked_at: string;
    updated_at: string;
  }[];
};

function isLiveShipmentStatus(status: string): boolean {
  return !NON_LIVE_SHIPMENT_STATUSES.includes(status.toLowerCase() as (typeof NON_LIVE_SHIPMENT_STATUSES)[number]);
}

function pickPrimaryShipment<T extends { status: string; booked_at: string }>(shipments: T[]): T | null {
  if (!shipments.length) return null;
  const sorted = [...shipments].sort((a, b) => Date.parse(b.booked_at) - Date.parse(a.booked_at));
  return sorted.find((s) => isLiveShipmentStatus(s.status)) ?? sorted[0] ?? null;
}

export async function listCourierManagement(filters: CourierListFilters): Promise<{
  rows: CourierManagementRow[];
  total: number;
  counts: CourierTabCounts;
  error?: string;
}> {
  const db = await createSupabaseServerClient();

  const countOrders = async (statuses?: readonly OrderStatus[]) => {
    let q = db.from("orders").select("id", { count: "exact", head: true });
    if (statuses?.length) q = q.in("status", statuses);
    return (await q).count ?? 0;
  };

  const [allCount, pendingCount, confirmedCount, deliveredCount, cancelledCount, bookableRes, liveShipmentsCount] =
    await Promise.all([
      countOrders(),
      countOrders(["pending"]),
      countOrders(BOOKABLE_ORDER_STATUSES),
      countOrders(["delivered"]),
      countOrders(["cancelled", "returned"]),
      db
        .from("orders")
        .select("id, shipments(status)")
        .in("status", BOOKABLE_ORDER_STATUSES)
        .order("placed_at", { ascending: false })
        .limit(2000),
      db
        .from("shipments")
        .select("id", { count: "exact", head: true })
        .not("status", "in", `(${[...NON_LIVE_SHIPMENT_STATUSES, ...TERMINAL_SHIPMENT_DONE].join(",")})`)
        .then((r) => r.count ?? 0),
    ]);

  const notSentCount = ((bookableRes.data ?? []) as { shipments: { status: string }[] }[]).filter(
    (o) => !o.shipments.some((s) => isLiveShipmentStatus(s.status)),
  ).length;

  const counts: CourierTabCounts = {
    all: allCount,
    pending: pendingCount,
    confirmed: confirmedCount,
    in_transit: liveShipmentsCount,
    delivered: deliveredCount,
    cancelled: cancelledCount,
    not_sent: notSentCount,
  };

  const term =
    filters.q
      ?.trim()
      .replace(/^#/, "")
      .replace(/[,()*%]/g, "") || "";
  const matchedOrderIds = new Set<string>();
  let restrictByOrderIds: string[] | null = null;

  // The courier filter and the in-transit tab filter through an inner join on shipments, so no long ID
  // lists end up in the request URL. Only the "not sent" tab and consignment search resolve IDs first.
  const innerJoin = filters.ctab === "in_transit" || filters.courier !== "all";

  if (filters.ctab === "not_sent") {
    // Most recent first, capped so the IN (...) list stays well inside URL limits.
    restrictByOrderIds = ((bookableRes.data ?? []) as { id: string; shipments: { status: string }[] }[])
      .filter((o) => !o.shipments.some((s) => isLiveShipmentStatus(s.status)))
      .map((o) => o.id)
      .slice(0, 150);
  }

  if (term.length >= 3) {
    const { data: sMatches } = await db
      .from("shipments")
      .select("order_id")
      .or(`consignment_id.ilike.%${term}%,tracking_code.ilike.%${term}%`)
      .limit(100);
    for (const r of sMatches ?? []) matchedOrderIds.add(r.order_id as string);
  }

  if (restrictByOrderIds !== null && restrictByOrderIds.length === 0) {
    return { rows: [], total: 0, counts };
  }

  let q = db
    .from("orders")
    .select(
      `id, number, status, payment_status, customer_name, phone, address_line, area, district, grand_total, placed_at,
       shipments${innerJoin ? "!inner" : ""}(id, courier, consignment_id, tracking_code, tracking_url, status, cod_amount, booked_at, updated_at)`,
      { count: "exact" },
    )
    .order("placed_at", { ascending: false })
    .range((filters.page - 1) * COURIER_PER_PAGE, filters.page * COURIER_PER_PAGE - 1);

  if (filters.ctab === "pending") q = q.eq("status", "pending");
  else if (filters.ctab === "confirmed") q = q.in("status", BOOKABLE_ORDER_STATUSES);
  else if (filters.ctab === "delivered") q = q.eq("status", "delivered");
  else if (filters.ctab === "cancelled") q = q.in("status", ["cancelled", "returned"]);

  if (filters.courier !== "all") q = q.eq("shipments.courier", filters.courier);
  if (filters.ctab === "in_transit")
    q = q.not("shipments.status", "in", `(${[...NON_LIVE_SHIPMENT_STATUSES, ...TERMINAL_SHIPMENT_DONE].join(",")})`);
  if (restrictByOrderIds !== null) q = q.in("id", restrictByOrderIds);

  if (term) {
    const phone = term.replace(/[\s-]/g, "").replace(/^\+?88/, "");
    const orParts = [
      `number.ilike.%${term}%`,
      `customer_name.ilike.%${term}%`,
      ...(/^\d{4,11}$/.test(phone) ? [`phone.ilike.%${phone}%`] : []),
      ...[...matchedOrderIds].map((id) => `id.eq.${id}`),
    ];
    q = q.or(orParts.join(","));
  }

  const { data, count, error } = await q;
  if (error) {
    return { rows: [], total: 0, counts, error: "Couldn't load courier shipments." };
  }

  const orders = (data ?? []) as unknown as RawOrder[];
  const picked = orders.map((o) => ({ order: o, primary: pickPrimaryShipment(o.shipments ?? []) }));
  const shipmentIds = picked.map((p) => p.primary?.id).filter((id): id is string => !!id);

  // Load sync/error columns separately so older DBs keep working if migration isn't applied yet.
  const extraById = new Map<string, { last_synced_at: string | null; booking_error: string | null }>();
  const eventsByShipment = new Map<string, CourierShipmentEvent[]>();

  if (shipmentIds.length) {
    const [extraRes, eventsRes] = await Promise.all([
      db.from("shipments").select("id, last_synced_at, booking_error").in("id", shipmentIds),
      db
        .from("shipment_events")
        .select("id, shipment_id, status, description, occurred_at")
        .in("shipment_id", shipmentIds)
        .order("occurred_at", { ascending: false })
        .limit(shipmentIds.length * 10),
    ]);
    for (const r of extraRes.data ?? []) {
      extraById.set(r.id as string, {
        last_synced_at: (r.last_synced_at as string | null) ?? null,
        booking_error: (r.booking_error as string | null) ?? null,
      });
    }
    for (const ev of eventsRes.data ?? []) {
      const sid = ev.shipment_id as string;
      const list = eventsByShipment.get(sid) ?? [];
      list.push(ev as CourierShipmentEvent);
      eventsByShipment.set(sid, list);
    }
  }

  const rows: CourierManagementRow[] = picked.map(({ order: o, primary }) => {
    const isLive = primary ? isLiveShipmentStatus(primary.status) : false;
    const extra = primary ? extraById.get(primary.id) : undefined;
    const codToCollect = o.payment_status === "paid" ? 0 : o.grand_total;
    const address = [o.address_line, o.area, o.district].filter(Boolean).join(", ");
    return {
      id: o.id,
      number: o.number,
      status: o.status,
      payment_status: o.payment_status,
      customer_name: o.customer_name,
      phone: o.phone,
      address,
      grand_total: o.grand_total,
      cod_to_collect: codToCollect,
      placed_at: o.placed_at,
      shipment: primary
        ? {
            ...primary,
            last_synced_at: extra?.last_synced_at ?? null,
            booking_error: extra?.booking_error ?? null,
            events: eventsByShipment.get(primary.id) ?? [],
          }
        : null,
      is_live_shipment: isLive,
      can_book: !isLive && BOOKABLE_ORDER_STATUSES.includes(o.status),
    };
  });

  return { rows, total: count ?? 0, counts };
}
