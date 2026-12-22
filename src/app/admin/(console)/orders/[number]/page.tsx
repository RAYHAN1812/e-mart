import { RiskCheck } from "./risk-check";
import { VerificationSummary } from "@/components/admin/verification-summary";
import type { Verification } from "@/lib/checkout/verification";
import { PhoneHistoryCard } from "@/components/admin/phone-history-card";
import { getPhoneHistory } from "@/lib/admin/phone-history";
import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertTriangle, Phone } from "lucide-react";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { getAdminOrder, paymentLabel, paymentStatusLabel, shipmentStatusLabel } from "@/lib/admin/orders";
import { can, canViewRisk } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { areaLabel, districtLabel } from "@/lib/bd-locations";
import { bnDateTime, bnNum, countOf } from "@/lib/bn";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { nextStatuses, orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import { pathaoConfigured, pathaoMissing } from "@/lib/couriers/pathao";
import { steadfastConfigured } from "@/lib/couriers/steadfast";
import { OrderRefunds } from "../../refunds/order-refunds";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { HISTORY_PREFIX } from "@/lib/order-history";
import {
  CourierBooking,
  EditOrder,
  NoteForm,
  OrderComments,
  RefreshShipment,
  StatusActions,
  type Comment,
} from "./order-actions";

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
  const phoneHistory = await getPhoneHistory(o.phone);
  const canWrite = can(ctx, "orders.write");
  const items = o.items as Item[];
  const history = [
    ...(o.history as {
      id: number;
      from_status: OrderStatus | null;
      to_status: OrderStatus;
      note: string | null;
      created_at: string;
    }[]),
  ].sort((a, b) => a.created_at.localeCompare(b.created_at));
  const rawNotes = [...(o.notes as { id: string; body: string; created_at: string; author_id: string | null }[])].sort(
    (a, b) => a.created_at.localeCompare(b.created_at),
  );
  const authorIds = [...new Set(rawNotes.map((n) => n.author_id).filter((x): x is string => !!x))];
  const adminDb = createSupabaseAdminClient();
  const names = new Map<string, string>();
  await Promise.all(
    authorIds.map(async (id) => {
      const { data } = await adminDb.auth.admin.getUserById(id);
      const email = data.user?.email;
      names.set(id, email ? email.split("@")[0]! : "Admin");
    }),
  );
  const comments: Comment[] = rawNotes.map((n) => ({
    id: n.id,
    body: n.body.startsWith(HISTORY_PREFIX) ? n.body.slice(HISTORY_PREFIX.length) : n.body,
    created_at: n.created_at,
    author: n.author_id ? (names.get(n.author_id) ?? "Admin") : "System",
    mine: n.author_id === ctx.userId,
    system: n.body.startsWith(HISTORY_PREFIX),
  }));
  const commentTimes = Object.fromEntries(rawNotes.map((n) => [n.id, when(n.created_at)]));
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
  // Result of the automatic checkout check, when there was one. Absent before the migration is applied.
  // Fraud and risk details are for staff who can act on orders (see canViewRisk); others never receive them.
  const showRisk = canViewRisk(ctx);
  const { data: verificationRow } = showRisk
    ? await (
        await createSupabaseServerClient()
      )
        .from("order_verifications")
        .select("verification")
        .eq("order_id", o.id)
        .maybeSingle<{ verification: Verification }>()
    : { data: null };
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
    <div className="mx-auto max-w-6xl space-y-5">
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

      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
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

          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Timeline</h2>
            <ol className="space-y-3 text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex gap-3">
                  <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
                  <div>
                    <p>
                      {h.from_status
                        ? `${orderStatusLabel[h.from_status]} to ${orderStatusLabel[h.to_status]}`
                        : `Placed as ${orderStatusLabel[h.to_status].toLowerCase()}`}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {when(h.created_at)}
                      {h.note ? `. ${h.note}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </section>

          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-3 text-sm font-medium">Order comments (internal, customers never see these)</h2>
            <NoteForm orderId={o.id} number={o.number} />
            <OrderComments number={o.number} comments={comments} when={commentTimes} />
          </section>

          {showRisk ? (
            <>
              <section className="rounded-lg border bg-card p-4">
                <h2 className="mb-2 text-sm font-medium">Delivery risk</h2>
                <RiskCheck phone={o.phone} />
              </section>

              <section className="rounded-lg border bg-card p-4">
                <h2 className="mb-2 text-sm font-medium">Checkout verification</h2>
                <VerificationSummary v={verificationRow?.verification ?? null} />
              </section>
            </>
          ) : null}
        </div>

        <aside className="space-y-5">
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-2 font-medium">Customer</h2>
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
                    <Link href={`/admin/customers/${customer.id}`} className="text-primary hover:underline">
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
                <AlertTriangle className="size-4" aria-hidden="true" /> cancelledBefore {bnNum(cancelledBefore)}earlier
                orders were not delivered. Call to confirm.
              </p>
            ) : null}
          </section>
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
                  quantity: number;
                  variant_title: string;
                }) => ({
                  id: i.id,
                  name: i.product_name,
                  variant_id: String(i.variant_id ?? ""),
                  quantity: i.quantity,
                  unit_price: Number(i.unit_price),
                  variants: (variantRows ?? [])
                    .filter((v) => v.product_id === i.product_id && (v.is_active || v.id === i.variant_id))
                    .map((v) => ({ id: v.id as string, title: v.title as string })),
                }),
              )}
            />
          ) : null}
          <section className="rounded-lg border bg-card p-4">
            <h2 className="mb-2 text-sm font-medium">Customer history (internal)</h2>
            <PhoneHistoryCard h={phoneHistory} />
          </section>
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-2 font-medium">Delivery address</h2>
            <p>{o.address_line}</p>
            <p>
              {o.area ? `${areaLabel(o.district, o.area)}, ` : ""}
              {districtLabel(o.district)}
              {o.postcode ? ` ${o.postcode}` : ""}
            </p>
            <p className="mt-2 text-muted-foreground">
              {bnNum(o.delivery_min_days)} From {bnNum(o.delivery_max_days)} days expected
            </p>
            {o.customer_note ? (
              <p className="mt-3 rounded-md bg-accent/15 p-2.5">Customer note: {o.customer_note}</p>
            ) : null}
          </section>
          <section className="rounded-lg border bg-card p-4 text-sm">
            <h2 className="mb-2 font-medium">Payment</h2>
            <p>
              {paymentLabel[o.payment_method] ?? o.payment_method},{" "}
              <span>{paymentStatusLabel[o.payment_status] ?? o.payment_status}</span>
            </p>
            {(
              o.payments as {
                id: string;
                provider: string;
                amount: number;
                status: string;
                provider_payment_id: string | null;
              }[]
            ).map((p) => (
              <p key={p.id} className="mt-1 text-muted-foreground">
                {paymentLabel[p.provider] ?? p.provider}: {formatBDT(p.amount)},{" "}
                {paymentStatusLabel[p.status] ?? p.status}
                {p.provider_payment_id ? `, ref ${p.provider_payment_id}` : ""}
              </p>
            ))}
          </section>
          <OrderRefunds ctx={ctx} orderId={o.id} total={o.grand_total} />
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
                    href={`/admin/suppliers?tab=couriers&q=${encodeURIComponent(o.number)}`}
                    className="inline-block text-xs text-primary hover:underline"
                  >
                    View in Courier Management →
                  </Link>
                </div>
              );
            })()}
          </section>
          {Object.keys(o.attribution ?? {}).length ? (
            <section className="rounded-lg border bg-card p-4 text-sm">
              <h2 className="mb-2 font-medium">Source</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
                {Object.entries(o.attribution as Record<string, string>)
                  .filter(([k]) => !k.startsWith("_"))
                  .map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="text-muted-foreground">{k}</dt>
                      <dd className="truncate">{String(v)}</dd>
                    </div>
                  ))}
              </dl>
            </section>
          ) : null}
        </aside>
      </div>
    </div>
  );
}
