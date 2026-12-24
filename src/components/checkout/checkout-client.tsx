"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useState, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { buyNowStore, cartStore, clearBuyNow, clearCart, setBuyNowQuantity, setQuantity } from "@/lib/stores/cart";
import type { DeliveryFees, TermsText } from "@/lib/checkout/types";
import type { CheckoutPrefill } from "@/lib/account/prefill";
import { CheckoutForm, ReceivedNotice } from "./checkout-form";
import { OrderSuccess, type Placed } from "./order-success";

const subscribeNoop = () => () => {};

/** Kept for this tab only, so a refresh after ordering still shows the confirmation instead of an empty cart. */
const LAST_ORDER = "sm.checkout.done";

function lastOrder(): Placed | null {
  try {
    return JSON.parse(sessionStorage.getItem(LAST_ORDER) ?? "null") as Placed | null;
  } catch {
    return null;
  }
}

/** Nothing to order: the order just placed in this tab, or an invitation to shop. */
function NothingToOrder({ buyNow }: { buyNow: boolean }) {
  const [placed] = useState(lastOrder);
  if (placed) return <OrderSuccess placed={placed} />;
  return (
    <div className="rounded-lg border bg-card p-8 text-center">
      <p className="text-lg font-medium">{buyNow ? "কোনো পণ্য বেছে নেওয়া হয়নি।" : "আপনার কার্ট খালি।"}</p>
      <Button asChild className="mt-4">
        <Link href="/products">কেনাকাটা শুরু করুন</Link>
      </Button>
    </div>
  );
}

/**
 * The checkout at /checkout. It orders the cart, or, at /checkout?now=1 (the অর্ডার করুন buttons), only the one
 * product that was picked. Either way the − / + buttons change the quantity and the server re-quotes the totals.
 */
export function CheckoutClient({
  methods,
  fees,
  prefill,
  terms,
}: {
  methods: Record<string, boolean>;
  fees?: DeliveryFees;
  prefill?: CheckoutPrefill | null;
  terms?: TermsText;
}) {
  const buyNow = useSearchParams().get("now") === "1";
  const [received, setReceived] = useState("");
  const [placed, setPlaced] = useState<Placed | null>(null);
  const cartLines = cartStore.use();
  const nowLines = buyNowStore.use();
  const lines = buyNow ? nowLines : cartLines;
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  if (placed) return <OrderSuccess placed={placed} />;
  if (received) return <ReceivedNotice message={received} />;
  // As tall as the screen, like the form that replaces it, so the footer doesn't jump in and out of view.
  if (!hydrated)
    return (
      <div className="min-h-dvh">
        <div className="h-96 animate-pulse rounded-lg bg-secondary" />
      </div>
    );
  if (!lines.length) return <NothingToOrder buyNow={buyNow} />;
  return (
    <CheckoutForm
      items={lines.map((l) => ({ variant_id: l.variantId, quantity: l.quantity }))}
      methods={methods}
      fees={fees}
      prefill={prefill ?? undefined}
      terms={terms}
      source={buyNow ? "buy_now" : "checkout"}
      onPlaced={(placed) => {
        try {
          sessionStorage.setItem(LAST_ORDER, JSON.stringify(placed));
        } catch {
          // Storage is off: the confirmation is still shown, only a refresh loses it.
        }
        setPlaced(placed);
        (buyNow ? clearBuyNow : clearCart)();
      }}
      onReceived={(m) => {
        setReceived(m);
        (buyNow ? clearBuyNow : clearCart)();
      }}
      onQuantity={buyNow ? setBuyNowQuantity : setQuantity}
      onRemove={buyNow ? clearBuyNow : (id) => setQuantity(id, 0)}
    />
  );
}
