"use client";
import { CHECKOUT_HEADING } from "@/components/checkout/checkout-form";
import { UiTextProvider, useUiText } from "@/components/ui-settings-provider";
import { Check, Truck } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { DeliveryFees, Quote } from "@/lib/checkout/types";
import { CheckoutForm } from "@/components/checkout/checkout-form";
import type { LandingCheckout, LandingDelivery, PricingTier } from "@/lib/landing/config";
import type { LandingVariant as Variant } from "@/lib/landing/prices";
import { packVariant } from "@/lib/landing/packs";
import { bnNum } from "@/lib/bn";
import { LANDING_TEXTS, rawText, textOf, type LandingTexts } from "@/lib/landing/texts";
import { formatBDT } from "@/lib/money";
import { rememberedCheckout } from "@/lib/stores/checkout-memory";
import { takaOf, track, type TrackedItem } from "@/lib/tracking/data-layer";
import { cn } from "@/lib/utils";

/** Which label a pack gets that can't be ordered. */
const stockKey = (v: Variant) => (v.available > 0 ? "pack_low_stock" : "pack_sold_out");

/** True when checkout charges no delivery for this many pieces. */
const isFree = (v: Variant, qty: number) => v.free_from !== null && qty >= v.free_from;

/**
 * Variant / Pax Tier selector + full order form in one block for landing pages.
 * Prices always come from real database product variants (`compute_quote` / `place_order`),
 * or from the pack staff priced on this page, which the database reads again when ordering.
 */
export function LandingOrder({
  variants,
  methods,
  fees,
  slug,
  pricingMode = "regular",
  pricingTitle = "প্যাকেজ নির্বাচন করুন",
  tiers = [],
  accentColor,
  ctaBgColor,
  ctaTextColor,
  priceNote,
  showDeliveryTime = true,
  preview = false,
  delivery,
  product,
  design,
  picture = null,
  texts: own,
  shownName,
}: {
  variants: Variant[];
  methods: Record<string, boolean>;
  fees?: DeliveryFees;
  slug: string;
  pricingMode?: "regular" | "pax";
  pricingTitle?: string;
  tiers?: PricingTier[];
  accentColor?: string;
  ctaBgColor?: string;
  ctaTextColor?: string;
  /** Optional line under the price (empty hides it). */
  priceNote?: string;
  /** false hides the delivery-time line in the order summary. */
  showDeliveryTime?: boolean;
  /** Wording and look of the order form on this page. */
  design?: LandingCheckout;
  /** The page's own wording of its labels and messages. */
  texts?: LandingTexts;
  /** The product's name on this page, when it has its own. Orders still record the real product. */
  shownName?: string;
  /** The product's picture, for the order summary of the preview. */
  picture?: string | null;
  /** Preview for staff: everything works like on the live page, but nothing is saved, counted or ordered. */
  preview?: boolean;
  /** Delivery on this page: whether it has its own charges, and what it says about them. */
  delivery?: LandingDelivery;
  /** The product as ads and analytics know it. */
  product?: { id: string; name: string; category?: string; brand?: string };
}) {
  const deliveryTexts = { freeText: delivery?.custom ? delivery.free_text : undefined, note: delivery?.note };
  const freeBadge = deliveryTexts.freeText ?? textOf(own, "free_badge");
  const inStock = variants.filter((v) => v.available > 0);
  const firstInStock = inStock[0] ?? variants[0];

  // Resolve active pax tiers against real variants so browser never invents prices.
  const resolvedTiers =
    pricingMode === "pax"
      ? tiers
          .map((t) => {
            // A pack staff priced sends the option they chose (or the default). Older ones fall back to one in stock.
            const matched = packVariant(t, variants) ?? (t.price ? undefined : firstInStock);
            if (!matched || !t.quantity) return null;
            const qty = t.quantity;
            const unit = matched.sale_price ?? matched.price;
            const compareUnit =
              matched.compare_at_price && matched.compare_at_price > unit ? matched.compare_at_price : null;
            const total = t.price ?? unit * qty;
            const compareTotal = t.price ? (t.original_price ?? null) : compareUnit ? compareUnit * qty : null;
            return {
              ...t,
              variant: matched,
              quantity: qty,
              total,
              compareTotal,
              savings: compareTotal && compareTotal > total ? compareTotal - total : 0,
              // Only what checkout really does, never a promise typed into the page.
              freeDelivery: t.free_delivery || isFree(matched, qty),
              outOfStock: matched.available < qty,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
      : [];

  const defaultTier =
    resolvedTiers.find((t) => t.is_default && !t.outOfStock) ??
    resolvedTiers.find((t) => !t.outOfStock) ??
    resolvedTiers[0];

  const uiText = useUiText();
  const [selectedTierId, setSelectedTierId] = useState<string | undefined>(defaultTier?.id);
  const [variantId, setVariantId] = useState(defaultTier?.variant.id ?? firstInStock?.id);
  const [qty, setQty] = useState(defaultTier?.quantity ?? 1);

  // After a refresh the shopper finds the pack or option they had chosen, if it can still be ordered.
  const restored = useRef(false);
  useEffect(() => {
    if (restored.current || preview) return;
    restored.current = true;
    const kept = rememberedCheckout(`landing:${slug}`)?.draft.items[0];
    if (!kept) return;
    const tier = resolvedTiers.find(
      (t) =>
        !t.outOfStock &&
        t.variant.id === kept.variant_id &&
        (kept.pack ? t.id === kept.pack : !t.price && t.quantity === kept.quantity),
    );
    const option = variants.find((v) => v.id === kept.variant_id && v.available >= kept.quantity);
    if (resolvedTiers.length ? !tier : !option) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- browser storage can't be read while rendering on the server
    setSelectedTierId(tier?.id);
    setVariantId(kept.variant_id);
    setQty(kept.quantity);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with the packs the page opened with
  }, [preview, slug]);

  /** The shopper turned to the order form: pressed an order button, chose a pack or touched a field. */
  const [started, setStarted] = useState(false);
  const itemOf = (variant: string, total: number, quantity: number): TrackedItem => ({
    item_id: product!.id,
    item_name: product!.name,
    item_brand: product!.brand,
    item_category: product!.category,
    item_variant: variant,
    price: takaOf(Math.round(total / quantity)),
    quantity,
  });
  const choices = useRef(0);
  const choose = (name: string, total: number, quantity: number) => {
    if (!product || preview) return;
    choices.current += 1;
    track("select_item", [itemOf(name, total, quantity)], {
      key: `select_item:${slug}:${name}:${choices.current}`,
      value: takaOf(total),
    });
  };
  useEffect(() => {
    if (preview || !product || !firstInStock) return;
    const total = defaultTier?.total ?? firstInStock.sale_price ?? firstInStock.price;
    const items = [itemOf(defaultTier?.label ?? firstInStock.title, total, defaultTier?.quantity ?? 1)];
    for (const event of ["view_landing_page", "view_item"] as const)
      track(event, items, { key: `${event}:landing:${slug}`, value: takaOf(total) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, with what the page opened with
  }, [preview, slug]);

  /** The order is saved: the choices above the form have done their work. */
  const [placed, setPlaced] = useState(false);
  useEffect(() => {
    // The bar at the bottom of a phone screen hides too (landing-view.tsx).
    document.documentElement.toggleAttribute("data-lp-ordered", placed);
    return () => document.documentElement.removeAttribute("data-lp-ordered");
  }, [placed]);

  /** The first turn to the form counts as adding the chosen pack to the cart: this page has no cart button. */
  const added = useRef(false);
  const start = () => {
    setStarted(true);
    if (added.current || preview || !product || !firstInStock) return;
    added.current = true;
    const pack = pricingMode === "pax" ? resolvedTiers.find((t) => t.id === selectedTierId) : undefined;
    const option = variants.find((v) => v.id === variantId) ?? firstInStock;
    const total = pack?.total ?? (option.sale_price ?? option.price) * qty;
    track("add_to_cart", [itemOf(pack?.label ?? option.title, total, qty)], {
      key: `add_to_cart:landing:${slug}`,
      value: takaOf(total),
    });
  };
  const startNow = useRef(start);
  useEffect(() => {
    startNow.current = start;
  });

  // Order buttons anywhere on the page glide to this form. The address of the page stays as it was.
  useEffect(() => {
    if (preview) return;
    const onClick = (e: MouseEvent) => {
      const link = (e.target as Element).closest?.('a[href="#order"]');
      const form = link && document.getElementById("order");
      if (!form || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      startNow.current();
      const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      form.scrollIntoView({ behavior: calm ? "auto" : "smooth" });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [preview]);

  if (!firstInStock || !inStock.length) {
    return (
      <p
        data-lp="out_of_stock"
        className="rounded-xl border bg-card p-6 text-center font-medium whitespace-pre-line text-foreground"
      >
        {textOf(own, "out_of_stock")}
      </p>
    );
  }

  const activeVariant = variants.find((x) => x.id === variantId) ?? firstInStock;
  const max = Math.min(activeVariant.available, 10);
  const unitPrice = activeVariant.sale_price ?? activeVariant.price;
  const showPaxCards = pricingMode === "pax" && resolvedTiers.length > 0;
  // A pack with its own price is sold as it is: the shopper picks a pack, not a number of pieces.
  const chosen = showPaxCards ? resolvedTiers.find((t) => t.id === selectedTierId && t.price) : undefined;
  const freeNow = chosen ? chosen.freeDelivery : isFree(activeVariant, qty);
  const heading = design ? design.heading : "চেকআউট";
  const accent = accentColor || "#006B43";
  /** What the database will answer for this choice, worked out here because a draft has no prices there yet. */
  const previewQuote = (district: string): Quote => {
    const price = chosen ? chosen.total : unitPrice * qty;
    const inside = district === "Dhaka";
    const charge = freeNow ? 0 : ((inside ? fees?.inside : fees?.outside) ?? 0);
    return {
      lines: [
        {
          variant_id: activeVariant.id,
          product_id: "",
          name: product?.name ?? activeVariant.title,
          variant_title: chosen?.label || (variants.length > 1 ? activeVariant.title : ""),
          sku: "",
          image_path: picture,
          unit_price: Math.round(price / qty),
          regular_price: activeVariant.price,
          quantity: qty,
          line_total: price,
        },
      ],
      subtotal: price,
      discount: 0,
      delivery_fee: charge,
      tax: 0,
      tax_included: false,
      total: price + charge,
      zone: {
        id: "preview",
        code: inside ? "dhaka_city" : "outside_dhaka",
        name: (inside ? fees?.insideName : fees?.outsideName) ?? "",
        // Sample days, so staff see the delivery time line.
        min_days: 1,
        max_days: 3,
        free_shipping_threshold: null,
      },
      coupon: null,
      coupon_error: null,
      errors: [],
    };
  };

  const packLine = !chosen
    ? qty > 1
      ? { key: "chosen_count", text: textOf(own, "chosen_count", { quantity: qty, price: formatBDT(unitPrice) }) }
      : { key: "chosen_label", text: textOf(own, "chosen_label") }
    : {
        key: "chosen_pack",
        text:
          qty > 1
            ? textOf(own, "chosen_pack", { pack: chosen.label, quantity: bnNum(qty) })
            : rawText(own, "chosen_pack") && chosen.label,
      };
  const optionTitle = textOf(own, "option_title");

  return (
    <div className="space-y-5">
      {placed ? null : showPaxCards ? (
        <fieldset className="space-y-2.5">
          <legend
            data-lp="pricing_title"
            className={pricingTitle ? "text-sm font-semibold text-foreground" : "sr-only"}
          >
            {pricingTitle || "প্যাকেজ নির্বাচন করুন"}
          </legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {resolvedTiers.map((t) => {
              const selected = t.id === selectedTierId;
              return (
                <button
                  key={t.id}
                  type="button"
                  disabled={t.outOfStock}
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedTierId(t.id);
                    setVariantId(t.variant.id);
                    setQty(t.quantity);
                    if (!selected) choose(t.label, t.total, t.quantity);
                  }}
                  className={cn(
                    "relative flex flex-col justify-between rounded-xl border-2 p-4 text-left transition-all disabled:cursor-not-allowed disabled:opacity-45",
                    selected ? "shadow-md" : "border-border bg-white hover:border-black/25",
                  )}
                  style={selected ? { borderColor: accent, backgroundColor: `${accent}0D` } : undefined}
                >
                  {t.badge ? (
                    <span
                      data-lp="package_badge"
                      className="absolute -top-2.5 right-3 rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white shadow-xs"
                      style={{ backgroundColor: "var(--lp-secondary)" }}
                    >
                      {t.badge}
                    </span>
                  ) : null}

                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-0.5">
                      <p data-lp="package" className="font-bold text-foreground">
                        {t.label}
                      </p>
                      {t.subtitle ? (
                        <p data-lp="package_text" className="text-xs whitespace-pre-line text-muted-foreground">
                          {t.subtitle}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className={cn(
                        "grid size-5 shrink-0 place-items-center rounded-full border",
                        selected ? "text-white" : "border-black/25 bg-white",
                      )}
                      style={selected ? { backgroundColor: accent, borderColor: accent } : undefined}
                    >
                      {selected ? <Check className="size-3" /> : null}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-baseline justify-between gap-2 border-t border-black/5 pt-2.5">
                    <div>
                      <span data-lp="price" className="lp-price text-lg font-extrabold">
                        {formatBDT(t.total)}
                      </span>
                      {t.compareTotal ? (
                        <span data-lp="old_price" className="ml-1.5 text-xs text-muted-foreground line-through">
                          {formatBDT(t.compareTotal)}
                        </span>
                      ) : null}
                    </div>
                    {t.outOfStock ? (
                      textOf(own, stockKey(t.variant)) ? (
                        <span
                          data-lp={stockKey(t.variant)}
                          className="rounded-full bg-black/10 px-2 py-0.5 text-[11px] font-semibold text-foreground"
                        >
                          {textOf(own, stockKey(t.variant))}
                        </span>
                      ) : null
                    ) : t.freeDelivery && freeBadge ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <Truck className="size-3" aria-hidden />
                        <span data-lp="free_badge">{freeBadge}</span>
                      </span>
                    ) : t.savings > 0 && textOf(own, "pack_saving") ? (
                      <span
                        data-lp="pack_saving"
                        className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900"
                      >
                        {textOf(own, "pack_saving", { amount: formatBDT(t.savings) })}
                      </span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>
        </fieldset>
      ) : variants.length > 1 ? (
        <fieldset>
          <legend
            data-lp="option_title"
            className={optionTitle ? "mb-2 text-sm font-medium text-foreground" : "sr-only"}
          >
            {optionTitle || LANDING_TEXTS.option_title}
          </legend>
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
                  if (x.id !== variantId) choose(x.title, x.sale_price ?? x.price, 1);
                }}
                className={cn(
                  "rounded-lg border-2 px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-40",
                  x.id === variantId ? "font-semibold" : "border-border bg-white text-foreground",
                )}
                style={
                  x.id === variantId
                    ? { borderColor: accent, backgroundColor: `${accent}10`, color: accent }
                    : undefined
                }
              >
                {x.title}
                {isFree(x, 1) && freeBadge ? ` • ${freeBadge}` : ""}
              </button>
            ))}
          </div>
        </fieldset>
      ) : null}

      <div
        hidden={placed}
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4 text-foreground"
      >
        <div>
          {packLine.text ? (
            <p data-lp={packLine.key} className="text-xs font-medium text-muted-foreground">
              {packLine.text}
            </p>
          ) : null}
          <div className="flex items-baseline gap-2">
            <p data-lp="price" className="lp-price text-2xl font-extrabold">
              {formatBDT(chosen ? chosen.total : unitPrice * qty)}
            </p>
            {chosen ? (
              chosen.compareTotal ? (
                <p data-lp="old_price" className="text-sm text-muted-foreground line-through">
                  {formatBDT(chosen.compareTotal)}
                </p>
              ) : null
            ) : activeVariant.compare_at_price && activeVariant.compare_at_price > unitPrice ? (
              <p data-lp="old_price" className="text-sm text-muted-foreground line-through">
                {formatBDT(activeVariant.compare_at_price * qty)}
              </p>
            ) : null}
          </div>
          {priceNote?.trim() ? (
            <p data-lp="price_note" className="mt-0.5 text-xs text-muted-foreground">
              {priceNote.trim()}
            </p>
          ) : null}
        </div>
        {freeNow && freeBadge ? (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
            <Truck className="size-3.5" aria-hidden />
            <span data-lp="free_badge">{freeBadge}</span>
          </span>
        ) : null}
      </div>

      <div
        onFocusCapture={start}
        style={
          ctaBgColor
            ? ({
                "--lp-cta-bg": ctaBgColor,
                "--lp-cta-text": ctaTextColor || "#FFFFFF",
              } as React.CSSProperties)
            : undefined
        }
        className={cn(
          "lp-checkout rounded-xl bg-white p-1 text-foreground",
          ctaBgColor &&
            "[&_button[type=submit]]:bg-[var(--lp-cta-bg)] [&_button[type=submit]]:text-[var(--lp-cta-text)] [&_button[type=submit]]:hover:opacity-90",
        )}
      >
        {preview ? (
          <p className="mb-3 rounded-lg border border-dashed p-2 text-center text-xs text-muted-foreground">
            Preview: you can try the form, but no order is placed.
          </p>
        ) : null}
        <UiTextProvider
          {...uiText}
          deliveryTime={showDeliveryTime ? textOf(own, "sum_time", { shop: uiText.deliveryTime }) : ""}
        >
          {placed || !heading ? null : (
            <h2 data-co="heading" data-lp="co_heading" className={CHECKOUT_HEADING}>
              {heading}
            </h2>
          )}
          {placed || !design?.description ? null : (
            <p data-co="text" data-lp="co_text" className="mb-4 text-center text-sm whitespace-pre-line">
              {design.description}
            </p>
          )}
          <CheckoutForm
            items={[
              { variant_id: activeVariant.id, quantity: qty, landing: slug, ...(chosen ? { pack: chosen.id } : {}) },
            ]}
            onQuantity={chosen ? undefined : (_, q) => setQty(Math.max(1, Math.min(max, q)))}
            methods={methods}
            fees={fees}
            source={`landing:${slug}`}
            summaryPosition="inline"
            landing={deliveryTexts}
            texts={own}
            shownName={shownName || undefined}
            started={started}
            onPlaced={() => setPlaced(true)}
            design={design}
            preview={preview ? previewQuote : undefined}
          />
        </UiTextProvider>
      </div>
    </div>
  );
}
