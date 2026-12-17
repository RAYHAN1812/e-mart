"use client";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cartStore, clearCart } from "@/lib/stores/cart";
import type { DeliveryFees } from "./address-fields";
import { CheckoutForm } from "./checkout-form";

const subscribeNoop = () => () => {};

/** The checkout at /checkout: it orders what is in the cart. The অর্ডার করুন buttons add the product to the cart and come here. */
export function CheckoutClient({ methods, fees }: { methods: Record<string, boolean>; fees?: DeliveryFees }) {
  const lines = cartStore.use();
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  if (!hydrated) return <div className="h-96 animate-pulse rounded-lg bg-secondary" />;
  if (!lines.length)
    return (
      <div className="rounded-lg border bg-card p-8 text-center">
        <p className="text-lg font-medium">আপনার কার্ট খালি।</p>
        <Button asChild className="mt-4">
          <Link href="/products">কেনাকাটা শুরু করুন</Link>
        </Button>
      </div>
    );
  return (
    <CheckoutForm
      items={lines.map((l) => ({ variant_id: l.variantId, quantity: l.quantity }))}
      methods={methods}
      fees={fees}
      onPlaced={clearCart}
    />
  );
}
