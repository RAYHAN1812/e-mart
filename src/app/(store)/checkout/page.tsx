import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutClient } from "@/components/checkout/checkout-client";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { deliveryFees, enabledPaymentMethods } from "@/lib/checkout/server";

export const metadata: Metadata = { title: "Checkout", robots: { index: false } };

export default function CheckoutPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Breadcrumbs
        items={[
          { name: "Cart", href: "/cart" },
          { name: "Checkout", href: "/checkout" },
        ]}
      />
      <h1 className="mt-2 mb-5 font-display text-2xl font-bold sm:text-3xl">Checkout</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-secondary" />}>
        <Checkout />
      </Suspense>
    </div>
  );
}

async function Checkout() {
  const [methods, fees] = await Promise.all([enabledPaymentMethods(), deliveryFees()]);
  return <CheckoutClient methods={methods} fees={fees} />;
}
