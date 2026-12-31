import { RiskCheck } from "./risk-check";
import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Phone } from "lucide-react";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { getAdminOrder, shipmentStatusLabel } from "@/lib/admin/orders";
import { can, canViewRisk } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { areaLabel, districtLabel } from "@/lib/bd-locations";
import { bnDateTime, bnNum, countOf } from "@/lib/bn";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { nextStatuses, type OrderStatus } from "@/lib/order-status";
import { pathaoConfigured, pathaoMissing } from "@/lib/couriers/pathao";
import { steadfastConfigured } from "@/lib/couriers/steadfast";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { CourierBooking, EditOrder, RefreshShipment, StatusActions } from "./order-actions";

export const metadata: Metadata = { title: "Order" };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  });

type Item = {
  id: string;
  free_delivery?: boolean;
  product_name: string;
  variant_title: string;
  sku: string;
  image_path: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
  discount_allocated: number;
};

export default function AdminOrderPage({ params }: PageProps<"/admin/orders/[number]">) {
  return (
    <Suspense fallback={<Skeleton className="h-[70vh]" />}>
      <AdminOrder params={params} />
    </Suspense>
  );
}

async function AdminOrder({ params }: Pick<PageProps<"/admin/orders/[number]">, "params">) {
  const ctx = await requirePermission("orders.read");
  const { number } = await params;
  const o = await getAdminOrder(number);
  if (!o) notFound();
  const status = o.status as OrderStatus;
  const canWrite = can(ctx, "orders.write");
  const items = o.items as Item[];
  // Variants of each ordered product, for swapping a package or variant on an order line.
  const productIds = [
    ...new Set(o.items.map((i: { product_id: string | null }) => i.product_id).filter(Boolean)),
  ] as string[];
  const { data: variantRows, error: variantRowsError } = productIds.length
    ? await (
        await createSupabaseServerClient()
      )
        .from("product_variants")
        .select("id,product_id,title,is_active")
        .in("product_id", productIds)
        .order("position")
    : { data: [], error: null };
  if (variantRowsError) throw new Error("Couldn't load the product variants for this order.");
  const customer = o.customer as {
    id: string;
    full_name: string;
    order_count: number;
    delivered_count: number;
    total_spent: number;
    is_blocked: boolean;
  } | null;
  const cancelledBefore = customer ? customer.order_count - customer.delivered_count - 1 : 0;
  const totals: [string, number][] = [
    ["Subtotal", o.subtotal],
    ...(o.discount_total
      ? [[`Discount${o.coupon_code ? ` (${o.coupon_code})` : ""}`, -o.discount_total] as [string, number]]
      : []),
    ["Delivery", o.delivery_fee],
    ...(o.tax_total ? [[o.tax_included ? "VAT included" : "VAT", o.tax_total] as [string, number]] : []),
  ];

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/admin/orders" className="text-sm text-primary hover:underline">
            Orders
          </Link>
          <h1 className="mt-0.5 flex items-center gap-3 text-xl font-semibold">
            {displayOrderNumber(o.number)} <OrderStatusBadge status={status} />
          </h1>
          <p className="text-sm text-muted-foreground">Placed {when(o.placed_at)}</p>
          <Link
            href={`/admin/invoice/${o.number}`}
            target="_blank"
            className="mt-1 inline-block text-sm text-primary hover:underline"
          >
            Print invoice
          </Link>
        </div>
      </div>

      {/* One column at every width: the customer with their address, then the items, the shipment and the delivery risk. Payment,
          the checkout check, refunds (../../refunds/order-refunds.tsx), notes and history are stored but not shown (owner's
          request, Dec 2026). */}
      <div className="min-w-0 space-y-5">
        <section className="rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-sm font-medium">Next step</h2>
          {can(ctx, "orders.write") ? (
            <StatusActions orderId={o.id} number={o.number} next={nextStatuses(status)} />
          ) : (
            <p className="text-sm text-muted-foreground">
              You can view this order. Ask an order manager to change its status.
            </p>
          )}
        </section>

        <section className="rounded-lg border bg-card p-4 text-sm">
          <h2 className="mb-2 font-medium">Customer information</h2>
          <p>{o.customer_name}</p>
          <a href={`tel:${o.phone}`} className="mt-1 inline-flex items-center gap-1.5 text-primary hover:underline">
            <Phone className="size-3.5" aria-hidden="true" /> {o.phone}
          </a>
          {o.email ? <p className="text-muted-foreground">{o.email}</p> : null}
          {customer ? (
            <p className="mt-3 text-muted-foreground">
              {countOf(customer.order_count, "order")}, {bnNum(customer.delivered_count)} delivered, total{" "}
              {formatBDT(customer.total_spent)}
              {can(ctx, "customers.read") ? (
                <>
                  {" "}
                  ·{" "}
                  <Link href={`/admin/customers/${customer.id}`} className="text-primary underline underline-offset-2">
                    Profile
                  </Link>
                </>
              ) : null}
            </p>
          ) : null}
          {customer?.is_blocked ? (
            <p className="mt-2 flex items-center gap-1.5 text-destructive">
              <AlertTriangle className="size-4" aria-hidden="true" /> This customer is blocked
            </p>
          ) : cancelledBefore >= 2 ? (
            <p className="mt-2 flex items-center gap-1.5 text-warning">
              <AlertTriangle className="size-4" aria-hidden="true" /> {bnNum(cancelledBefore)} earlier orders were not
              delivered. Call to confirm.
            </p>
          ) : null}
          <h3 className="mt-4 mb-1 font-medium">Delivery address</h3>
          <p>{o.address_line}</p>
          <p>
            {o.area ? `${areaLabel(o.district, o.area)}, ` : ""}
            {districtLabel(o.district)}
            {o.postcode ? ` ${o.postcode}` : ""}
          </p>
          <p className="mt-2 text-muted-foreground">
            Expected in {bnNum(o.delivery_min_days)} to {bnNum(o.delivery_max_days)} days
          </p>
          {o.customer_note ? (
            <p className="mt-3 rounded-md bg-accent/15 p-2.5">Customer note: {o.customer_note}</p>
          ) : null}
          {can(ctx, "orders.write") ? (
            <EditOrder
              orderId={o.id}
              number={o.number}
              values={{
                customer_name: o.customer_name,
                phone: o.phone,
                email: o.email ?? "",
                address_line: o.address_line,
                customer_note: o.customer_note ?? "",
              }}
              deliveryFee={Number(o.delivery_fee)}
              discount={Number(o.discount_total)}
              taxAdded={o.tax_included ? 0 : Number(o.tax_total)}
              lines={o.items.map(
                (i: {
                  id: string;
                  product_id: string | null;
                  product_name: string;
                  variant_id?: string | null;
                  unit_price: number;
                  line_total: number;
                  quantity: number;
                  variant_title: string;
                }) => ({
                  id: i.id,
                  name: i.product_name,
                  variant_id: String(i.variant_id ?? ""),
                  quantity: i.quantity,
                  unit_price: Number(i.unit_price),
                  line_total: Number(i.line_total),
                  variants: (variantRows ?? [])
                    .filter((v) => v.product_id === i.product_id && (v.is_active || v.id === i.variant_id))
                    .map((v) => ({ id: v.id as string, title: v.title as string })),
                }),
              )}
            />
          ) : null}
        </section>

        <section className="rounded-lg border bg-card">
          <h2 className="p-4 pb-2 text-sm font-medium">Items</h2>
          <ul className="divide-y border-t">
            {items.map((i) => (
              <li key={i.id} className="flex items-center gap-3 px-4 py-3 text-sm">
                <span className="relative size-12 shrink-0 overflow-hidden rounded bg-secondary">
                  {i.image_path ? (
                    <Image src={mediaUrl(i.image_path)!} alt="" fill sizes="48px" className="object-cover" />
                  ) : null}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{i.product_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {i.variant_title !== "Default" ? `${i.variant_title}, ` : ""}SKU {i.sku}
                    {i.free_delivery ? <span className="font-medium text-success"> · Free delivery</span> : null}
                  </p>
                </div>
                <span className="tabular text-muted-foreground">
                  {bnNum(i.quantity)} × {formatBDT(i.unit_price)}
                </span>
                <span className="tabular w-24 text-right">{formatBDT(i.line_total)}</span>
              </li>
            ))}
          </ul>
          <dl className="grid grid-cols-[1fr_auto] gap-y-1 border-t p-4 text-sm">
            {totals.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="tabular text-right">{v < 0 ? `−${formatBDT(-v)}` : formatBDT(v)}</dd>
              </div>
            ))}
            <dt className="mt-1 border-t pt-2 font-medium">Total</dt>
            <dd className="tabular mt-1 border-t pt-2 text-right font-medium">{formatBDT(o.grand_total)}</dd>
          </dl>
        </section>

        <section className="rounded-lg border bg-card p-4 text-sm">
          <h2 className="mb-2 font-medium">Shipment</h2>
          {(() => {
            const shipments = o.shipments as {
              id: string;
              courier: string;
              consignment_id: string | null;
              tracking_code: string | null;
              tracking_url: string | null;
              status: string;
              cod_amount: number;
              booked_at: string;
              last_synced_at: string | null;
              booking_error: string | null;
              events?: { id: number; status: string; description: string | null; occurred_at: string }[];
            }[];
            const live = shipments.filter((s) => !["cancelled", "failed", "returned"].includes(s.status));
            return (
              <div className="space-y-3">
                {shipments.map((s) => (
                  <div key={s.id} className="space-y-1">
                    <p>
                      <span className="font-medium capitalize">{s.courier}</span>,{" "}
                      {shipmentStatusLabel[s.status] ?? s.status}
                      {s.consignment_id ? `, ID ${s.consignment_id}` : ""}, collect {formatBDT(s.cod_amount)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {s.status === "failed" ? "Attempted" : "Booked"} {bnDateTime(s.booked_at)}
                      {s.consignment_id
                        ? s.last_synced_at
                          ? `. Last synced ${bnDateTime(s.last_synced_at)}`
                          : ". Not synced yet"
                        : ""}
                    </p>
                    {s.status === "failed" && s.booking_error ? (
                      <p className="text-destructive">
                        {s.booking_error}
                        {canWrite ? " You can try again below." : ""}
                      </p>
                    ) : null}
                    {s.tracking_url ? (
                      <a href={s.tracking_url} target="_blank" rel="noreferrer" className="text-primary underline">
                        Tracking {s.tracking_code}
                      </a>
                    ) : null}
                    {canWrite && s.consignment_id && (s.courier === "steadfast" || s.courier === "pathao") ? (
                      <RefreshShipment shipmentId={s.id} number={o.number} />
                    ) : null}
                    {s.events?.length ? (
                      <details className="pt-1 text-xs">
                        <summary className="cursor-pointer text-muted-foreground hover:text-foreground">
                          Status history ({s.events.length})
                        </summary>
                        <ul className="mt-1.5 space-y-1 border-l pl-2 text-muted-foreground">
                          {s.events.map((ev) => (
                            <li key={ev.id}>
                              <span className="font-medium text-foreground">
                                {shipmentStatusLabel[ev.status] ?? ev.status.replace(/_/g, " ")}
                              </span>{" "}
                              · {bnDateTime(ev.occurred_at)}
                              {ev.description ? <p>{ev.description}</p> : null}
                            </li>
                          ))}
                        </ul>
                      </details>
                    ) : null}
                  </div>
                ))}
                {canWrite && !live.length && ["confirmed", "processing", "packed"].includes(status) ? (
                  <CourierBooking
                    orderId={o.id}
                    number={o.number}
                    couriers={[
                      { id: "steadfast", name: "Steadfast", ready: steadfastConfigured() },
                      { id: "pathao", name: "Pathao", ready: pathaoConfigured(), missing: pathaoMissing() },
                    ]}
                  />
                ) : !shipments.length ? (
                  <p className="text-muted-foreground">Not booked yet. Confirm the order to book a courier.</p>
                ) : null}
                <Link
                  href={`/admin/couriers?q=${encodeURIComponent(o.number)}`}
                  className="inline-block text-xs text-primary hover:underline"
                >
                  View in Courier Management →
                </Link>
              </div>
            );
          })()}
        </section>

        {/* Loads by itself once the page is open. Only for staff who can act on orders; others never receive it. */}
        {canViewRisk(ctx) ? (
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-2 text-sm font-medium">Delivery risk</h2>
            <RiskCheck phone={o.phone} />
          </section>
        ) : null}
      </div>
    </div>
  );
}
