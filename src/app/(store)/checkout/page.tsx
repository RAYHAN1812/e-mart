import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutClient } from "@/components/checkout/checkout-client";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { getCheckoutPrefill } from "@/lib/account/prefill";
import { deliveryFees, enabledPaymentMethods } from "@/lib/checkout/server";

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
      <h1 className="mt-2 mb-5 font-display text-2xl font-bold sm:text-3xl">চেকআউট</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-secondary" />}>
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  const [methods, fees, prefill] = await Promise.all([enabledPaymentMethods(), deliveryFees(), getCheckoutPrefill()]);
  return <CheckoutClient methods={methods} fees={fees} prefill={prefill} />;
}
