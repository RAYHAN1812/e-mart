"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Banknote, Check, GitCompare, Minus, Plus, ShoppingBag } from "lucide-react";
import { Price } from "@/components/store/price";
import { WishlistButton } from "@/components/store/wishlist-button";
import { Button } from "@/components/ui/button";
import type { ProductVariant } from "@/lib/catalog/types";
import type { Paisa } from "@/lib/money";
import { addToCart } from "@/lib/stores/cart";
import { compareStore, rememberViewed, toggleCompare } from "@/lib/stores/lists";
import { showToast } from "@/lib/stores/toast";
import { formatBDT } from "@/lib/money";
import { bnNum } from "@/lib/bn";
import { cn } from "@/lib/utils";

type Flash = { variant_id: string; sale_price: Paisa; ends_at: string };

export function PurchasePanel({
  productId,
  name,
  variants,
  flash,
  image,
}: {
  productId: string;
  name: string;
  variants: ProductVariant[];
  flash: Flash[];
  image?: string;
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
  const buttons = useRef<HTMLDivElement>(null);
  const [showBar, setShowBar] = useState(false);
  useEffect(() => {
    const el = buttons.current;
    if (!el || !("IntersectionObserver" in window)) return;
    // The mobile buy bar appears once the main buttons have scrolled up out of view.
    const io = new IntersectionObserver(([e]) => setShowBar(!e.isIntersecting && e.boundingClientRect.top < 0));
    io.observe(el);
    return () => io.disconnect();
  }, []);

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
    if (thenCheckout) {
      // Order now: the order page shows only this product, so other cart items are never mixed in.
      router.push(`/checkout?buy=${variant.id}&qty=${qty}`);
      return;
    }
    addToCart({ variantId: variant.id, productId, quantity: qty });
    {
      setAdded(true);
      setTimeout(() => setAdded(false), 2500);
      const opts = Object.values(variant.options).join(", ");
      showToast({
        title: qty > 1 ? `${bnNum(qty)}টি কার্টে যোগ হয়েছে` : "কার্টে যোগ হয়েছে",
        body: opts ? `${name} (${opts})` : name,
        image,
        href: "/cart",
        action: "কার্ট দেখুন",
      });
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
                      "min-w-12 rounded-full border px-4 py-2 text-sm transition-all duration-200 active:scale-95",
                      selected[key] === val
                        ? "border-primary bg-primary font-medium text-primary-foreground shadow-[0_8px_18px_-10px_rgb(0_60_38/0.8)]"
                        : "border-input hover:-translate-y-0.5 hover:border-foreground",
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
          ? "এই কম্বিনেশনটি পাওয়া যাচ্ছে না"
          : available <= 0
            ? "স্টক শেষ"
            : available <= 5
              ? `স্টকে মাত্র ${bnNum(available)}টি বাকি`
              : "স্টকে আছে"}
        {variant ? <span className="ml-2 font-normal text-muted-foreground">পণ্য কোড {variant.sku}</span> : null}
      </p>

      <div ref={buttons} className="flex flex-wrap items-center gap-3">
        <div className="flex h-12 items-center rounded-full border border-input">
          <button
            type="button"
            onClick={() => setQty((q) => Math.max(1, q - 1))}
            disabled={qty <= 1}
            className="grid h-full w-11 place-items-center disabled:opacity-40"
            aria-label="পরিমাণ কমান"
          >
            <Minus className="size-4" />
          </button>
          <output className="tabular w-8 overflow-hidden text-center" aria-label="পরিমাণ">
            <span key={qty} className="block animate-in duration-200 fade-in-0 zoom-in-75">
              {qty}
            </span>
          </output>
          <button
            type="button"
            onClick={() => setQty((q) => Math.min(maxQty, q + 1))}
            disabled={qty >= maxQty}
            className="grid h-full w-11 place-items-center disabled:opacity-40"
            aria-label="পরিমাণ বাড়ান"
          >
            <Plus className="size-4" />
          </button>
        </div>
        <Button
          size="lg"
          variant="accent"
          className="shine flex-1 rounded-full transition-transform active:scale-[0.98]"
          disabled={!variant || available <= 0}
          onClick={() => add(true)}
        >
          <ShoppingBag /> অর্ডার করুন
        </Button>
        <Button
          size="lg"
          variant="outline"
          className="flex-1 rounded-full transition-transform active:scale-[0.98]"
          disabled={!variant || available <= 0}
          onClick={() => add(false)}
        >
          {added ? (
            <>
              <Check className="animate-pop" /> কার্টে যোগ হয়েছে
            </>
          ) : (
            "কার্টে যোগ করুন"
          )}
        </Button>
      </div>

      <div className="flex flex-wrap gap-3">
        <WishlistButton productId={productId} name={name} withLabel />
        <button
          type="button"
          aria-pressed={comparing}
          onClick={() => setCompareMsg(toggleCompare(productId) ? null : "সর্বোচ্চ ৪টি পণ্য তুলনা করা যায়। আগে একটি সরান।")}
          className={cn(
            "inline-flex h-12 items-center gap-2 rounded-full border border-input px-5 text-sm font-medium transition-colors hover:bg-secondary",
            comparing && "border-primary text-primary",
          )}
        >
          <GitCompare className="size-4" aria-hidden="true" />
          {comparing ? "তুলনায় যোগ হয়েছে" : "তুলনা করুন"}
        </button>
      </div>
      <p className="flex items-center gap-2 rounded-2xl bg-success/[0.07] px-4 py-3 text-sm text-success">
        <Banknote className="size-4 shrink-0" aria-hidden="true" />
        ক্যাশ অন ডেলিভারি আছে। বিকাশ, নগদ, রকেট বা কার্ডেও পেমেন্ট করা যাবে।
      </p>

      {compareMsg ? (
        <p role="status" className="text-sm text-warning">
          {compareMsg}
        </p>
      ) : null}
      <div
        className={cn(
          "fixed inset-x-0 bottom-16 z-30 border-t bg-background/95 px-4 py-3 shadow-[0_-12px_30px_-18px_rgb(0_60_38/0.5)] backdrop-blur transition-transform duration-300 md:bottom-0 lg:hidden",
          showBar ? "translate-y-0" : "pointer-events-none translate-y-[150%]",
        )}
        aria-hidden={!showBar}
      >
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="tabular text-sm font-semibold">{formatBDT(price)}</p>
          </div>
          <Button
            size="lg"
            className="rounded-full"
            disabled={!variant || available <= 0}
            variant="accent"
            tabIndex={showBar ? 0 : -1}
            onClick={() => add(true)}
          >
            <ShoppingBag /> অর্ডার করুন
          </Button>
        </div>
      </div>
    </div>
  );
}
