import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutClient } from "@/components/checkout/checkout-client";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { deliveryFees, enabledPaymentMethods } from "@/lib/checkout/server";

export const metadata: Metadata = { title: "Order", robots: { index: false } };

/** The order page opened by the অর্ডার করুন buttons: /order?buy=<variant>&qty=N orders just that product. */
export default function OrderPage() {
  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
      <Breadcrumbs items={[{ name: "Order", href: "/order" }]} />
      <h1 className="mt-2 mb-5 font-display text-2xl font-bold sm:text-3xl">Order</h1>
      <Suspense fallback={<div className="h-96 animate-pulse rounded-lg bg-secondary" />}>
        <Order />
      </Suspense>
    </div>
  );
}

async function Order() {
  const [methods, fees] = await Promise.all([enabledPaymentMethods(), deliveryFees()]);
  return <CheckoutClient methods={methods} fees={fees} />;
}
