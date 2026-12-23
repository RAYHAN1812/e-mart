import { displayOrderNumber } from "@/lib/order-number";
import { getUiSettings } from "@/lib/ui-settings/get";
import { fillTemplate } from "@/lib/ui-settings/schema";
import { CheckCircle2, Package, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getBrand } from "@/lib/brand/get-brand";
import { bnNum } from "@/lib/bn";
import { bnPlace } from "@/lib/bd-locations-bn";
import { bnDigits } from "@/lib/bn";
import { currentTimeMs } from "@/lib/landing/layout";
import { shouldTrackPurchase } from "@/lib/tracking/purchase";
import { DataLayerEvent } from "@/components/tracking/data-layer-event";
import { formatBDT } from "@/lib/money";
import { takaOf } from "@/lib/tracking/data-layer";
import type { OrderStatus } from "@/lib/order-status";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const metadata: Metadata = { title: "অর্ডার সম্পন্ন হয়েছে", robots: { index: false, follow: false } };

type Order = {
  number: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: string;
  customer_name: string;
  phone: string;
  district: string;
  area: string;
  address_line: string;
  subtotal: number;
  discount_total: number;
  delivery_fee: number;
  tax_total: number;
  coupon_code: string | null;
  placed_at: string;
  grand_total: number;
  delivery_min_days: number;
  delivery_max_days: number;
  order_items: {
    product_id: string | null;
    product_name: string;
    variant_title: string;
    quantity: number;
    line_total: number;
  }[];
};

const statusBn: Record<OrderStatus, string> = {
  pending: "অপেক্ষমাণ",
  confirmed: "নিশ্চিত",
  processing: "প্রস্তুত হচ্ছে",
  packed: "প্যাক করা হয়েছে",
  shipped: "পাঠানো হয়েছে",
  out_for_delivery: "ডেলিভারির পথে",
  delivered: "ডেলিভারি হয়েছে",
  cancelled: "বাতিল",
  returned: "ফেরত এসেছে",
  refunded: "টাকা ফেরত দেওয়া হয়েছে",
};
const payBn: Record<string, string> = {
  cod: "ক্যাশ অন ডেলিভারি",
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  sslcommerz: "কার্ড বা অনলাইন ব্যাংকিং",
};

export default function OrderPage(props: PageProps<"/order/[number]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <Suspense
        fallback={
          <div className="min-h-dvh">
            <div className="h-96 animate-pulse rounded-lg bg-secondary" />
          </div>
        }
      >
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
      "number, status, payment_method, payment_status, customer_name, phone, district, area, address_line, subtotal, discount_total, delivery_fee, tax_total, coupon_code, placed_at, grand_total, delivery_min_days, delivery_max_days, order_items(product_id, product_name, variant_title, quantity, line_total)",
    )
    .eq("number", decodeURIComponent(number))
    .eq("tracking_token", token)
    .maybeSingle<Order>();
  if (!o) notFound();
  const brand = await getBrand();
  const { data: tids } = await db
    .from("products")
    .select("id, public_id")
    .in(
      "id",
      o.order_items.map((i) => i.product_id).filter((x): x is string => !!x),
    );
  const trackIds = Object.fromEntries((tids ?? []).map((r) => [r.id as string, String(r.public_id ?? r.id)]));
  const ui = (await getUiSettings()).texts;
  const statusText = [
    fillTemplate(ui.statusLine, { status: statusBn[o.status] ?? o.status }),
    fillTemplate(ui.estimatedDelivery, { min: bnNum(o.delivery_min_days), max: bnNum(o.delivery_max_days) }),
  ]
    .filter(Boolean)
    .join(" ");

  return (
    <div lang="bn" className="space-y-6">
      {shouldTrackPurchase(o, currentTimeMs()) ? (
        <DataLayerEvent
          event="purchase"
          transactionId={o.number}
          value={takaOf(o.grand_total)}
          shipping={takaOf(o.delivery_fee)}
          tax={takaOf(o.tax_total)}
          coupon={o.coupon_code ?? undefined}
          persist
          items={o.order_items.map((i, n) => ({
            item_id: (i.product_id && trackIds[i.product_id]) || i.product_id || `${o.number}-${n + 1}`,
            item_name: i.product_name,
            item_variant: i.variant_title || "Default",
            price: takaOf(Math.round(i.line_total / Math.max(i.quantity, 1))),
            quantity: i.quantity,
          }))}
        />
      ) : null}
      <div className="rounded-lg border bg-card p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        {/* Each text is the owner's; a blank one shows nothing. The page keeps a heading for screen readers. */}
        <h1 className={ui.thanksHeading ? "mt-3 font-sans text-2xl font-bold" : "sr-only"}>
          {ui.thanksHeading || `অর্ডার ${displayOrderNumber(o.number)}`}
        </h1>
        {ui.confirmMessage ? (
          <p className="mt-2 text-muted-foreground">
            {fillTemplate(ui.confirmMessage, { number: displayOrderNumber(o.number), phone: bnDigits(o.phone) })}
          </p>
        ) : null}
        {statusText ? <p className="mt-1 text-sm text-muted-foreground">{statusText}</p> : null}
      </div>

      <section className="rounded-lg border bg-card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-sans text-lg font-bold">
          <Package className="size-5 text-primary" aria-hidden /> অর্ডারের বিবরণ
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
            <dt>সাবটোটাল</dt>
            <dd>{formatBDT(o.subtotal)}</dd>
          </div>
          {o.discount_total ? (
            <div className="flex justify-between text-success">
              <dt>ছাড়</dt>
              <dd>-{formatBDT(o.discount_total)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between">
            <dt>ডেলিভারি চার্জ</dt>
            <dd>{o.delivery_fee ? formatBDT(o.delivery_fee) : "ফ্রি"}</dd>
          </div>
          <div className="flex justify-between text-base font-bold">
            <dt>মোট</dt>
            <dd>{formatBDT(o.grand_total)}</dd>
          </div>
          <div className="flex justify-between text-muted-foreground">
            <dt>পেমেন্ট</dt>
            <dd>{payBn[o.payment_method] ?? o.payment_method}</dd>
          </div>
        </dl>
      </section>

      <section className="rounded-lg border bg-card p-5 text-sm">
        <h2 className="mb-2 font-sans text-lg font-bold">ডেলিভারি ঠিকানা</h2>
        <p>{o.customer_name}</p>
        <p>{o.address_line}</p>
        <p>
          {bnPlace(o.area)}, {bnPlace(o.district)}
        </p>
      </section>

      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href={`/track-order?order=${encodeURIComponent(o.number)}`}>অর্ডার ট্র্যাক করুন</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/products">কেনাকাটা চালিয়ে যান</Link>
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
