import { CheckCircle2, Package, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getBrand } from "@/lib/brand/get-brand";
import { bnNum } from "@/lib/bn";
import { areaLabel, districtLabel } from "@/lib/bd-locations";
import { bnDigits } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import { payMethod } from "@/lib/payment-labels";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "Order confirmed", robots: { index: false, follow: false } };

type Order = {
  number: string;
  status: OrderStatus;
  payment_method: string;
  customer_name: string;
  phone: string;
  district: string;
  area: string;
  address_line: string;
  subtotal: number;
  discount_total: number;
  delivery_fee: number;
  grand_total: number;
  delivery_min_days: number;
  delivery_max_days: number;
  order_items: { product_name: string; variant_title: string; quantity: number; line_total: number }[];
};

export default function OrderPage(props: PageProps<"/order/[number]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-secondary" />}>
        <Confirmation {...props} />
      </Suspense>
    </div>
  );
}

async function Confirmation({ params, searchParams }: PageProps<"/order/[number]">) {
  const { number } = await params;
  const t = (await searchParams).t;
  const token = typeof t === "string" ? t : "";
  if (!/^[0-9a-f]{32}$/.test(token)) notFound();
  const db = createSupabaseAdminClient();
  const { data: o } = await db
    .from("orders")
    .select(
      "number, status, payment_method, customer_name, phone, district, area, address_line, subtotal, discount_total, delivery_fee, grand_total, delivery_min_days, delivery_max_days, order_items(product_name, variant_title, quantity, line_total)",
    )
    .eq("number", decodeURIComponent(number))
    .eq("tracking_token", token)
    .maybeSingle<Order>();
  if (!o) notFound();
  const brand = await getBrand();

  return (
    <div className="space-y-6">
      <div className="rounded-lg border bg-card p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        <h1 className="mt-3 font-display text-2xl font-bold">Thank you, your order has been placed!</h1>
        <p className="mt-2 text-muted-foreground">
          Order number <strong className="text-foreground">{o.number}</strong>. We’ll call you shortly on{" "}
          {bnDigits(o.phone)} to confirm the order.
        </p>
        <p className="mt-1 text-sm text-muted-foreground">
          Current status: {orderStatusLabel[o.status]}. Estimated delivery in {bnNum(o.delivery_min_days)}–
          {bnNum(o.delivery_max_days)} days
        </p>
      </div>

      <section className="rounded-lg border bg-card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-display text-lg font-bold">
          <Package className="size-5 text-primary" aria-hidden /> Order details
        </h2>
        <ul className="divide-y text-sm">
          {o.order_items.map((i, idx) => (
            <li key={idx} className="flex justify-between gap-4 py-2">
              <span>
                {i.product_name}
                {i.variant_title !== "Default" ? ` (${i.variant_title})` : ""} × {bnNum(i.quantity)}
              </span>
              <span className="tabular-nums">{formatBDT(i.line_total)}</span>
            </li>
          ))}
        </ul>
        <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
          <div className="flex justify-between">
            <dt>Subtotal</dt>
            <dd>{formatBDT(o.subtotal)}</dd>
          </div>
          {o.discount_total ? (
            <div className="flex justify-between text-success">
              <dt>Discount</dt>
              <dd>-{formatBDT(o.discount_total)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>Delivery charges</dt>
            <dd>{o.delivery_fee ? formatBDT(o.delivery_fee) : "Free"}</dd>
          </div>
          <div className="flex justify-between text-base font-bold">
            <dt>Total</dt>
            <dd>{formatBDT(o.grand_total)}</dd>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <dt>Payment</dt>
            <dd>{payMethod(o.payment_method)}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-lg border bg-card p-5 text-sm">
        <h2 className="mb-2 font-display text-lg font-bold">Delivery address</h2>
        <p>{o.customer_name}</p>
        <p>{o.address_line}</p>
        <p>
          {areaLabel(o.district, o.area)}, {districtLabel(o.district)}
        </p>
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href={`/track-order?order=${encodeURIComponent(o.number)}`}>Track your order</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/products">Continue shopping</Link>
        </Button>
        {brand.contact.phone ? (
          <Button asChild variant="ghost">
            <a href={`tel:${brand.contact.phone}`}>
              <Phone aria-hidden /> {brand.contact.phone}
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
