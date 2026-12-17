"use client";
import { Minus, Plus } from "lucide-react";
import { useState } from "react";
import type { DeliveryFees } from "@/components/checkout/address-fields";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import { bnNum } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

type Variant = {
  id: string;
  title: string;
  price: number;
  compare_at_price: number | null;
  available: number;
  sale_price?: number;
};

/** Variant, quantity and the full order form in one block, for landing pages. */
export function LandingOrder({
  variants,
  methods,
  fees,
  slug,
  ctaLabel,
}: {
  variants: Variant[];
  methods: Record<string, boolean>;
  fees?: DeliveryFees;
  slug: string;
  ctaLabel: string;
}) {
  const inStock = variants.filter((v) => v.available > 0);
  const [variantId, setVariantId] = useState(inStock[0]?.id ?? variants[0]?.id);
  const [qty, setQty] = useState(1);
  const v = variants.find((x) => x.id === variantId);
  if (!v || !inStock.length)
    return (
      <p className="rounded-lg border bg-card p-6 text-center font-medium">Sorry, this product is out of stock.</p>
    );
  const max = Math.min(v.available, 10);
  const price = v.sale_price ?? v.price;
  return (
    <div className="space-y-5">
      {variants.length > 1 ? (
        <fieldset>
          <legend className="mb-2 text-sm font-medium">Choose</legend>
          <div className="flex flex-wrap gap-2">
            {variants.map((x) => (
              <button
                key={x.id}
                type="button"
                disabled={x.available <= 0}
                aria-pressed={x.id === variantId}
                onClick={() => {
                  setVariantId(x.id);
                  setQty(1);
                }}
                className={cn(
                  "rounded-md border px-4 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-40",
                  x.id === variantId ? "border-primary bg-primary/5 font-semibold text-primary" : "bg-card",
                )}
              >
                {x.title}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-4">
        <div>
          <p className="text-2xl font-bold text-sale">{formatBDT(price)}</p>
          {v.compare_at_price && v.compare_at_price > price ? (
            <p className="text-sm text-muted-foreground line-through">{formatBDT(v.compare_at_price)}</p>
          ) : null}
        </div>
        <div className="inline-flex items-center rounded-md border" role="group" aria-label="Quantity">
          <button
            type="button"
            className="grid size-10 place-items-center hover:bg-secondary disabled:opacity-40"
            aria-label="Decrease"
            disabled={qty <= 1}
            onClick={() => setQty(qty - 1)}
          >
            <Minus className="size-4" />
          </button>
          <span className="w-10 text-center font-semibold tabular-nums" aria-live="polite">
            {bnNum(qty)}
          </span>
          <button
            type="button"
            className="grid size-10 place-items-center hover:bg-secondary disabled:opacity-40"
            aria-label="Increase"
            disabled={qty >= max}
            onClick={() => setQty(qty + 1)}
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>
      <CheckoutForm
        items={[{ variant_id: v.id, quantity: qty }]}
        methods={methods}
        fees={fees}
        source={`landing:${slug}`}
        summaryPosition="inline"
        submitLabel={ctaLabel}
      />
    </div>
  );
}
