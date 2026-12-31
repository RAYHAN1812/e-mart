"use client";
import { useCallback, useEffect, useState } from "react";
import { checkoutSetupAction } from "@/app/(store)/checkout/actions";
import { Button } from "@/components/ui/button";
import { CheckoutForm } from "./checkout-form";

type Setup = Awaited<ReturnType<typeof checkoutSetupAction>>;

export const checkoutSkeleton = <div className="h-[32rem] animate-pulse rounded-lg bg-secondary" aria-busy="true" />;

/**
 * The order form inside a page that is saved for everyone (product pages, product cards). What it needs of today's
 * delivery charges and of a signed-in customer is asked for when it opens.
 */
export function InlineCheckout({
  variantId,
  idPrefix,
  summaryPosition,
  onPlaced,
}: {
  variantId: string;
  idPrefix?: string;
  summaryPosition?: "side" | "inline";
  onPlaced?: () => void;
}) {
  const [setup, setSetup] = useState<Setup | null>(null);
  const [failed, setFailed] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const load = useCallback(() => {
    checkoutSetupAction().then(setSetup, () => setFailed(true));
  }, []);
  useEffect(load, [load]);

  if (!setup)
    return failed ? (
      <div role="alert" className="space-y-3 rounded-lg border bg-card p-6 text-center">
        <p>অর্ডার ফর্মটি আনা যায়নি। ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।</p>
        <Button
          type="button"
          onClick={() => {
            setFailed(false);
            load();
          }}
        >
          আবার চেষ্টা করুন
        </Button>
      </div>
    ) : (
      checkoutSkeleton
    );
  return (
    <CheckoutForm
      items={[{ variant_id: variantId, quantity }]}
      onQuantity={(_, n) => setQuantity(n)}
      methods={setup.methods}
      fees={setup.fees}
      prefill={setup.prefill ?? undefined}
      terms={setup.terms}
      source="buy_now"
      idPrefix={idPrefix}
      summaryPosition={summaryPosition}
      onPlaced={onPlaced}
    />
  );
}
