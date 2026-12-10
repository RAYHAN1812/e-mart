"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { cartStore, clearCart, MAX_QTY, setQuantity } from "@/lib/stores/cart";
import type { DeliveryFees } from "./address-fields";
import { CheckoutForm } from "./checkout-form";

const subscribeNoop = () => () => {};
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The order page. With ?buy=<variant>&qty=N (from an "অর্ডার করুন" button) it orders just that product
 * and leaves the cart alone; otherwise it orders everything in the cart.
 */
export function CheckoutClient({ methods, fees }: { methods: Record<string, boolean>; fees?: DeliveryFees }) {
  const lines = cartStore.use();
  const params = useSearchParams();
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const buy = params.get("buy");
  const buyNow = buy && uuid.test(buy) ? { variant_id: buy, quantity: clampQty(params.get("qty")) } : null;
  if (!hydrated) return <div className="h-96 animate-pulse rounded-lg bg-secondary" />;
  if (buyNow)
    return (
      <>
        {lines.some((l) => l.variantId !== buyNow.variant_id) ? (
          <p className="mb-4 rounded-md bg-secondary px-3 py-2 text-sm">
            This order will only contain this product. The other products stay in your{" "}
            <Link href="/cart" className="font-medium text-primary underline">
              cart
            </Link>
            .
          </p>
        ) : null}
        <CheckoutForm
          items={[buyNow]}
          methods={methods}
          fees={fees}
          source="buy_now"
          onPlaced={() => setQuantity(buyNow.variant_id, 0)}
        />
      </>
    );
  if (!lines.length)
    return (
      <div className="rounded-lg border bg-card p-8 text-center">
        <p className="text-lg font-medium">Your cart is empty.</p>
        <Button asChild className="mt-4">
          <Link href="/products">Start shopping</Link>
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

function clampQty(v: string | null) {
  const n = Math.floor(Number(v));
  return Number.isFinite(n) && n >= 1 ? Math.min(n, MAX_QTY) : 1;
}
