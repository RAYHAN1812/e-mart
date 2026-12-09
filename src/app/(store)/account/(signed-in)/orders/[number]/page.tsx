import { payMethod, payStatus } from "@/lib/payment-labels";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { getMyOrder, requireCustomer } from "@/lib/account/queries";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";

export const metadata: Metadata = { title: "অর্ডারের বিস্তারিত" };

export default async function OrderPage({ params }: PageProps<"/account/orders/[number]">) {
  const { number } = await params;
  await requireCustomer(`/account/orders/${number}`);
  const order = await getMyOrder(number);
  if (!order) notFound();
  const rows: [string, number][] = [
    ["পণ্যের দাম", order.subtotal],
    ...(order.discount_total
      ? [[`ছাড়${order.coupon_code ? ` (${order.coupon_code})` : ""}`, -order.discount_total] as [string, number]]
      : []),
    ["ডেলিভারি চার্জ", order.delivery_fee],
  ];
  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link href="/account" className="text-sm text-primary hover:underline">
            সব অর্ডার
          </Link>
          <h2 className="mt-1 font-display text-2xl">Order {order.number}</h2>
        </div>
        <div className="flex items-center gap-3">
          <OrderStatusBadge status={order.status} />
          <Link href={`/track-order?order=${order.number}`} className="text-sm text-primary hover:underline">
            ট্র্যাক করুন
          </Link>
        </div>
      </div>
      <ul className="divide-y rounded-xl border">
        {order.items.map((i) => (
          <li key={i.id} className="flex gap-4 p-4">
            <span className="relative size-16 shrink-0 overflow-hidden rounded-md bg-surface">
              {i.image_path ? (
                <Image src={mediaUrl(i.image_path)!} alt="" fill sizes="64px" className="object-cover" />
              ) : null}
            </span>
            <div className="flex-1">
              <p className="font-medium">{i.product_name}</p>
              <p className="text-sm text-muted-foreground">
                {i.variant_title !== "Default" ? `${i.variant_title}, ` : ""}
                {i.quantity} × {formatBDT(i.unit_price)}
              </p>
            </div>
            <p className="tabular">{formatBDT(i.line_total)}</p>
          </li>
        ))}
      </ul>
      <div className="grid gap-6 sm:grid-cols-2">
        <div className="rounded-xl border p-4 text-sm">
          <p className="font-medium">Delivery to</p>
          <p className="mt-1 text-muted-foreground">
            {order.customer_name}, {order.phone}
            <br />
            {order.address_line}, {order.area}, {order.district}
          </p>
        </div>
        <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 rounded-xl border p-4 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{k}</dt>
              <dd className="tabular text-right">{v < 0 ? `−${formatBDT(-v)}` : formatBDT(v)}</dd>
            </div>
          ))}
          <dt className="border-t pt-2 font-medium">Total</dt>
          <dd className="tabular border-t pt-2 text-right font-medium">{formatBDT(order.grand_total)}</dd>
          <dt className="text-muted-foreground">Payment</dt>
          <dd className="text-right capitalize">
            {payMethod(order.payment_method)}, {payStatus(order.payment_status)}
          </dd>
        </dl>
      </div>
    </section>
  );
}
