"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Check, GitCompare, Minus, Plus } from "lucide-react";
import { Price } from "@/components/store/price";
import { WishlistButton } from "@/components/store/wishlist-button";
import { Button } from "@/components/ui/button";
import type { ProductVariant } from "@/lib/catalog/types";
import type { Paisa } from "@/lib/money";
import { addToCart } from "@/lib/stores/cart";
import { compareStore, rememberViewed, toggleCompare } from "@/lib/stores/lists";
import { cn } from "@/lib/utils";

type Flash = { variant_id: string; sale_price: Paisa; ends_at: string };

export function PurchasePanel({
  productId,
  name,
  variants,
  flash,
}: {
  productId: string;
  name: string;
  variants: ProductVariant[];
  flash: Flash[];
}) {
  const router = useRouter();
  const optionKeys = useMemo(() => [...new Set(variants.flatMap((v) => Object.keys(v.options)))], [variants]);
  const initial =
    variants.find((v) => v.is_default && v.available > 0) ?? variants.find((v) => v.available > 0) ?? variants[0];
  const [selected, setSelected] = useState<Record<string, string>>(initial?.options ?? {});
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);
  const [compareMsg, setCompareMsg] = useState<string | null>(null);
  const comparing = compareStore.use().includes(productId);

  useEffect(() => rememberViewed(productId), [productId]);

  const variant = optionKeys.length
    ? variants.find((v) => optionKeys.every((k) => v.options[k] === selected[k]))
    : variants[0];
  const sale = variant ? flash.find((f) => f.variant_id === variant.id) : undefined;
  const price = sale ? sale.sale_price : (variant?.price ?? 0);
  const compareAt = sale ? Math.max(variant?.compare_at_price ?? 0, variant?.price ?? 0) : variant?.compare_at_price;
  const available = variant?.available ?? 0;
  const maxQty = Math.min(available, 10);

  const add = (thenCheckout: boolean) => {
    if (!variant || available <= 0) return;
    addToCart({ variantId: variant.id, productId, quantity: qty });
    if (thenCheckout) router.push("/checkout");
    else {
      setAdded(true);
      setTimeout(() => setAdded(false), 2500);
    }
  };

  return (
    <div className="space-y-6">
      <Price price={price} compareAt={compareAt} size="lg" />

      {optionKeys.map((key) => {
        const values = [...new Set(variants.map((v) => v.options[key]).filter(Boolean))];
        return (
          <fieldset key={key}>
            <legend className="mb-2 text-sm font-medium">
              {key}: <span className="text-muted-foreground">{selected[key]}</span>
            </legend>
            <div className="flex flex-wrap gap-2">
              {values.map((val) => {
                const candidate = variants.find(
                  (v) => v.options[key] === val && optionKeys.every((k) => k === key || v.options[k] === selected[k]),
                );
                const out = !candidate || candidate.available <= 0;
                return (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setSelected((s) => ({ ...s, [key]: val }))}
                    aria-pressed={selected[key] === val}
                    className={cn(
                      "min-w-12 rounded-md border px-3 py-2 text-sm",
                      selected[key] === val
                        ? "border-primary bg-primary/5 font-medium text-primary"
                        : "border-input hover:border-foreground",
                      out && "text-muted-foreground line-through decoration-1",
                    )}
                  >
                    {val}
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <p
        className={cn(
          "text-sm font-medium",
          available <= 0 ? "text-destructive" : available <= 5 ? "text-warning" : "text-success",
        )}
        aria-live="polite"
      >
        {!variant
          ? "This combination isn't available"
          : available <= 0
            ? "Out of stock"
            : available <= 5
              ? `Only ${available} left in stock`
              : "In stock"}
        {variant ? <span className="ml-2 font-normal text-muted-foreground">SKU {variant.sku}</span> : null}
      </p>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 items-center rounded-md border border-input">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            className="grid h-full w-11 place-items-center disabled:opacity-40"
            aria-label="Decrease quantity"
          >
            <Minus className="size-4" />
          </button>
          <output className="tabular w-8 text-center" aria-label="Quantity">
            {qty}
          </output>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
            disabled={qty >= maxQty}
            className="grid h-full w-11 place-items-center disabled:opacity-40"
            aria-label="Increase quantity"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <Button size="lg" className="flex-1" disabled={!variant || available <= 0} onClick={() => add(false)}>
          {added ? (
            <>
              <Check /> Added to cart
            </>
          ) : (
            "Add to cart"
          )}
        </Button>
        <Button
          size="lg"
          variant="accent"
          className="flex-1"
          disabled={!variant || available <= 0}
          onClick={() => add(true)}
        >
          Buy now
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <WishlistButton productId={productId} name={name} withLabel />
        <button
          type="button"
          aria-pressed={comparing}
          onClick={() =>
            setCompareMsg(toggleCompare(productId) ? null : "You can compare up to 4 products. Remove one first.")
          }
          className={cn(
            "inline-flex h-12 items-center gap-2 rounded-full border border-input px-5 text-sm font-medium hover:bg-secondary",
            comparing && "border-primary text-primary",
          )}
        >
          <GitCompare className="size-4" aria-hidden="true" />
          {comparing ? "Added to compare" : "Compare"}
        </button>
      </div>
      {compareMsg ? (
        <p role="status" className="text-sm text-warning">
          {compareMsg}
        </p>
      ) : null}
    </div>
  );
}
