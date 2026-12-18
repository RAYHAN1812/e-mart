"use client";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Check, ShoppingBag } from "lucide-react";
import { Price } from "@/components/store/price";
import { Button } from "@/components/ui/button";
import type { ProductVariant } from "@/lib/catalog/types";
import type { Paisa } from "@/lib/money";
import { addToCart, setBuyNow } from "@/lib/stores/cart";
import { rememberViewed } from "@/lib/stores/lists";
import { takaOf, track } from "@/lib/tracking/data-layer";
import { showToast } from "@/lib/stores/toast";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

type Flash = { variant_id: string; sale_price: Paisa; ends_at: string };

export function PurchasePanel({
  productId,
  name,
  category,
  variants,
  flash,
  image,
  packageSelect = false,
  heading,
  gallery,
  details,
  contact,
}: {
  productId: string;
  name: string;
  /** Category name, for tracking only. */
  category?: string;
  variants: ProductVariant[];
  flash: Flash[];
  image?: string;
  /** Show the variants as packages the shopper must pick from. */
  packageSelect?: boolean;
  /** Product name block and image gallery, placed by this layout (server-rendered). */
  heading: ReactNode;
  gallery: ReactNode;
  /** The details tabs, placed by this layout so phones can show them before the buy buttons. */
  details: ReactNode;
  /** Chat buttons shown under the price of a plain product. */
  contact?: ReactNode;
}) {
  const router = useRouter();
  // Keys starting with "_" are package notes (_note, _badge), not choosable options.
  const optionKeys = useMemo(
    () => [...new Set(variants.flatMap((v) => Object.keys(v.options)))].filter((k) => !k.startsWith("_")),
    [variants],
  );
  const initial =
    variants.find((v) => v.is_default && v.available > 0) ?? variants.find((v) => v.available > 0) ?? variants[0];
  const [selected, setSelected] = useState<Record<string, string>>(initial?.options ?? {});
  const [pkgId, setPkgId] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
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

  const variant = packageSelect
    ? variants.find((v) => v.id === pkgId)
    : optionKeys.length
      ? variants.find((v) => optionKeys.every((k) => v.options[k] === selected[k]))
      : variants[0];
  const needsPackage = packageSelect && !variant;
  const cheapest = [...variants].sort((a, b) => a.price - b.price)[0];
  const sale = variant ? flash.find((f) => f.variant_id === variant.id) : undefined;
  const price = sale ? sale.sale_price : (variant?.price ?? cheapest?.price ?? 0);
  const compareAt = sale ? Math.max(variant?.compare_at_price ?? 0, variant?.price ?? 0) : variant?.compare_at_price;
  const available = variant?.available ?? 0;
  useEffect(() => {
    track(
      "view_item",
      [{ item_id: productId, item_name: name, item_category: category, price: takaOf(price), quantity: 1 }],
      {
        key: `view_item:${productId}`,
      },
    );
    // One view per product page, not per package change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const add = (thenCheckout: boolean) => {
    if (!variant || available <= 0) return;
    if (thenCheckout) {
      setBuyNow({ variantId: variant.id, productId, quantity: 1 });
      router.push("/checkout?now=1");
      return;
    }
    addToCart({ variantId: variant.id, productId, quantity: 1 });
    track(
      "add_to_cart",
      [
        {
          item_id: productId,
          item_name: name,
          item_category: category,
          item_variant: variant.title,
          price: takaOf(price),
          quantity: 1,
        },
      ],
      { key: `add_to_cart:${variant.id}:${Date.now()}` },
    );
    {
      setAdded(true);
      setTimeout(() => setAdded(false), 2500);
      const opts = packageSelect
        ? variant.title
        : Object.entries(variant.options)
            .filter(([k]) => !k.startsWith("_"))
            .map(([, val]) => val)
            .join(", ");
      showToast({
        title: "Added to cart successfully",
        body: opts ? `${name} (${opts})` : name,
        image,
        href: "/cart",
        action: "View cart",
      });
    }
  };

  const unavailable = !variant || available <= 0;
  const buyButtons = (
    <div ref={buttons} className="grid gap-3">
      {needsPackage ? (
        <p role="status" className="text-sm font-medium text-destructive">
          অর্ডার করার আগে একটি প্যাকেজ নির্বাচন করুন।
        </p>
      ) : null}
      <Button
        size="lg"
        variant="accent"
        className="shine h-12 w-full rounded-full text-base transition-transform active:scale-[0.98]"
        disabled={unavailable}
        onClick={() => add(true)}
      >
        <ShoppingBag /> অর্ডার করুন
      </Button>
      <Button
        size="lg"
        className="h-12 w-full rounded-full text-base font-semibold transition-transform active:scale-[0.98]"
        disabled={unavailable}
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
  );

  // Phones, plain product: images, name, price, details, buttons. Package product: images, name, details,
  // packages, buttons. Laptops: images | name, price, buttons | packages, with the details underneath.
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_minmax(0,340px)] lg:gap-6">
      <div className="order-1 lg:col-start-1 lg:row-span-3 lg:row-start-1">{gallery}</div>
      <div className="order-2 lg:col-start-2 lg:row-start-1">{heading}</div>
      {!packageSelect ? (
        <div className="order-3 space-y-4 lg:col-start-2 lg:row-start-2 lg:self-start">
          <Price price={price} compareAt={compareAt} size="lg" />
          {contact}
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
                      (v) =>
                        v.options[key] === val && optionKeys.every((k) => k === key || v.options[k] === selected[k]),
                    );
                    const out = !candidate || candidate.available <= 0;
                    return (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setSelected((s) => ({ ...s, [key]: val }))}
                        aria-pressed={selected[key] === val}
                        className={cn(
                          "min-w-12 rounded-md border px-4 py-2 text-sm transition-all duration-200 active:scale-95",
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
        </div>
      ) : null}
      <div
        className={cn(
          "min-w-0 lg:order-none lg:col-span-3 lg:col-start-1 lg:row-start-4 lg:mt-4",
          packageSelect ? "order-3" : "order-4",
        )}
      >
        {details}
      </div>
      {packageSelect ? (
        <fieldset className="order-4 rounded-lg border bg-card p-4 lg:col-start-3 lg:row-span-3 lg:row-start-1 lg:self-start">
          <legend className="px-1 text-base font-semibold">প্যাকেজ নির্বাচন করুন *</legend>
          <div className="grid gap-2" role="radiogroup" aria-label="প্যাকেজ নির্বাচন করুন">
            {variants.map((v) => {
              const on = v.id === pkgId;
              const out = v.available <= 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={out}
                  onClick={() => setPkgId(v.id)}
                  className={cn(
                    "flex items-center justify-between gap-3 rounded-lg border-2 p-3 text-left transition-colors disabled:opacity-50",
                    on ? "border-primary bg-primary/5" : "border-input hover:border-foreground/40",
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border-2",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                      aria-hidden="true"
                    >
                      {on ? <Check className="size-3" /> : null}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="text-sm font-medium">{out ? `${v.title} (শেষ)` : v.title}</span>
                      {v.options._note ? (
                        <span className="text-xs text-muted-foreground">{v.options._note}</span>
                      ) : null}
                      {v.options._free_delivery === "1" ? (
                        <span className="text-xs font-medium text-primary">ফ্রি ডেলিভারি</span>
                      ) : null}
                      {v.options._badge ? (
                        <span className="mt-0.5 w-fit rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-foreground">
                          {v.options._badge}
                        </span>
                      ) : null}
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="tabular block text-base font-bold text-primary">{formatBDT(v.price)}</span>
                    {v.compare_at_price && v.compare_at_price > v.price ? (
                      <span className="tabular block text-xs text-muted-foreground line-through">
                        {formatBDT(v.compare_at_price)}
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : null}
      <div className="order-5 space-y-3 lg:col-start-2 lg:row-start-3 lg:self-start">
        {packageSelect ? <Price price={price} compareAt={needsPackage ? undefined : compareAt} size="lg" /> : null}
        {buyButtons}
      </div>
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
            disabled={unavailable}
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
