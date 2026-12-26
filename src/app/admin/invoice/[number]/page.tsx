import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { getAdminOrder } from "@/lib/admin/orders";
import { requirePermission } from "@/lib/auth/session";
import { bnDate } from "@/lib/bn";
import { getBrand } from "@/lib/brand/get-brand";
import { areaLabel, districtLabel } from "@/lib/bd-locations";
import { publicEnv } from "@/lib/env";
import { formatBDT } from "@/lib/money";
import { PrintButton } from "./print-button";

export const metadata: Metadata = { title: "Invoice", robots: { index: false } };

const payLabel: Record<string, string> = {
  cod: "Cash on delivery",
  sslcommerz: "Card / bank",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
};

export default function InvoicePage({ params }: PageProps<"/admin/invoice/[number]">) {
  return (
    <Suspense fallback={null}>
      <Invoice params={params} />
    </Suspense>
  );
}

type Item = {
  id: string;
  product_name: string;
  variant_title: string;
  sku: string;
  unit_price: number;
  quantity: number;
  line_total: number;
};

async function Invoice({ params }: Pick<PageProps<"/admin/invoice/[number]">, "params">) {
  await requirePermission("orders.read");
  const { number } = await params;
  const [o, brand] = await Promise.all([getAdminOrder(number), getBrand()]);
  if (!o) notFound();
  const items = o.items as Item[];
  const rows: [string, number][] = [
    ["Subtotal", o.subtotal],
    ...(o.discount_total ? [["Discount", -o.discount_total] as [string, number]] : []),
    ["Delivery charges", o.delivery_fee],
  ];
  const due = o.payment_method === "cod" && o.payment_status !== "paid" ? o.grand_total : 0;
  return (
    <main className="mx-auto max-w-3xl bg-white p-8 text-sm text-black print:p-0">
      <div className="mb-6 flex justify-end print:hidden">
        <PrintButton />
      </div>
      <header className="flex items-start justify-between gap-6 border-b pb-4">
        <div className="flex items-center gap-3">
          <BrandMark className="size-12" title={brand.name} />
          <div>
            <div className="text-lg font-bold">{brand.name}</div>
            <div className="text-xs text-neutral-600">{new URL(publicEnv.NEXT_PUBLIC_SITE_URL).host}</div>
            {brand.contact.phone ? <div className="text-xs text-neutral-600">{brand.contact.phone}</div> : null}
            <div className="text-xs text-neutral-600">{brand.contact.address}</div>
          </div>
        </div>
        <div className="text-right">
          <div className="text-xl font-bold">Invoice</div>
          <div className="font-mono">{displayOrderNumber(o.number)}</div>
          <div className="text-xs text-neutral-600">{bnDate(o.placed_at)}</div>
        </div>
      </header>
      <section className="grid grid-cols-2 gap-6 py-4">
        <div>
          <div className="text-xs text-neutral-500">Ship to</div>
          <div className="font-medium">{o.customer_name}</div>
          <div>{o.phone}</div>
          <div>{o.address_line}</div>
          <div>
            {o.area ? `${areaLabel(o.district, o.area)}, ` : ""}
            {districtLabel(o.district)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-xs text-neutral-500">Payment</div>
          <div>{payLabel[o.payment_method] ?? o.payment_method}</div>
        </div>
      </section>
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-y text-left text-xs text-neutral-600">
            <th className="py-2 font-medium">Item</th>
            <th className="py-2 text-right font-medium">Price</th>
            <th className="py-2 text-right font-medium">Quantity</th>
            <th className="py-2 text-right font-medium">Total</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id} className="border-b">
              <td className="py-2">
                {i.product_name}
                {i.variant_title ? <span className="text-neutral-600"> ({i.variant_title})</span> : null}
                <div className="font-mono text-[10px] text-neutral-500">{i.sku}</div>
              </td>
              <td className="tabular py-2 text-right">{formatBDT(i.unit_price)}</td>
              <td className="tabular py-2 text-right">{i.quantity.toLocaleString("en-GB")}</td>
              <td className="tabular py-2 text-right">{formatBDT(i.line_total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <dl className="mt-3 ml-auto w-64 space-y-1">
        {rows.map(([k, v]) => (
          <div key={k} className="flex justify-between">
            <dt className="text-neutral-600">{k}</dt>
            <dd className="tabular">{formatBDT(v)}</dd>
          </div>
        ))}
        <div className="flex justify-between border-t pt-1 font-bold">
          <dt>Grand total</dt>
          <dd className="tabular">{formatBDT(o.grand_total)}</dd>
        </div>
        {due ? (
          <div className="flex justify-between rounded bg-neutral-100 px-2 py-1 font-bold">
            <dt>Collect on delivery</dt>
            <dd className="tabular">{formatBDT(due)}</dd>
          </div>
        ) : null}
      </dl>
      <footer className="mt-10 border-t pt-3 text-center text-xs text-neutral-500">
        {brand.name} Thank you for shopping with
      </footer>
    </main>
  );
}
