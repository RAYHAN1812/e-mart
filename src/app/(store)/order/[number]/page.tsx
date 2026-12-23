import { CheckCircle2, Package, Phone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { getBrand } from "@/lib/brand/get-brand";
import { bnPlace } from "@/lib/bd-locations-bn";
import { ReceiptLines } from "@/components/checkout/receipt-lines";
import { getReceipt } from "@/lib/checkout/receipt";
import { DataLayerEvent } from "@/components/tracking/data-layer-event";

export const metadata: Metadata = { title: "অর্ডার সম্পন্ন হয়েছে", robots: { index: false, follow: false } };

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
  const found = await getReceipt(decodeURIComponent(number), token);
  if (!found) notFound();
  const { order: o, receipt } = found;
  const brand = await getBrand();

  return (
    <div lang="bn" className="space-y-6">
      {receipt.purchase ? <DataLayerEvent event="purchase" persist token={token} {...receipt.purchase} /> : null}
      <div className="rounded-lg border bg-card p-6 text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        {/* Each text is the owner's; a blank one shows nothing. The page keeps a heading for screen readers. */}
        <h1 className={receipt.heading ? "mt-3 font-sans text-2xl font-bold" : "sr-only"}>
          {receipt.heading || `অর্ডার ${receipt.number}`}
        </h1>
        {receipt.message ? <p className="mt-2 text-muted-foreground">{receipt.message}</p> : null}
        <p className="mt-3 inline-block rounded-md bg-primary/5 px-4 py-2 font-bold text-primary">
          অর্ডার নম্বর: <span className="tabular-nums">{receipt.number}</span>
        </p>
        {receipt.status ? <p className="mt-2 text-sm text-muted-foreground">{receipt.status}</p> : null}
      </div>

      <section className="rounded-lg border bg-card p-5">
        <h2 className="mb-3 flex items-center gap-2 font-sans text-lg font-bold">
          <Package className="size-5 text-primary" aria-hidden /> অর্ডারের বিবরণ
        </h2>
        <ReceiptLines receipt={receipt} payment={payBn[o.payment_method] ?? o.payment_method} />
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
