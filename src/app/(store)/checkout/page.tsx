import { SiteText } from "@/components/site-text";
import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutClient } from "@/components/checkout/checkout-client";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { getCheckoutPrefill } from "@/lib/account/prefill";
import { checkoutTerms, deliveryFees, enabledPaymentMethods } from "@/lib/checkout/server";

export const metadata: Metadata = { title: "চেকআউট", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div lang="bn" className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Breadcrumbs
        homeLabel="হোম"
        items={[
          { name: "কার্ট", href: "/cart" },
          { name: "চেকআউট", href: "/checkout" },
        ]}
      />
      <SiteText slot="checkout.heading" as="h1" className="mt-2 mb-5 block font-sans text-2xl font-bold sm:text-3xl" />
      <SiteText
        slot="checkout.notice"
        as="p"
        className="mb-4 block rounded-lg border bg-secondary/40 p-3 text-sm whitespace-pre-line"
      />
      <Suspense
        fallback={
          <div className="min-h-dvh">
            <div className="h-96 animate-pulse rounded-lg bg-secondary" />
          </div>
        }
      >
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  const [methods, fees, prefill, terms] = await Promise.all([
    enabledPaymentMethods(),
    deliveryFees(),
    getCheckoutPrefill(),
    checkoutTerms(),
  ]);
  return <CheckoutClient methods={methods} fees={fees} prefill={prefill} terms={terms} />;
}
