"use client";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Check, ShoppingBag, Truck } from "lucide-react";
import { useInlineCheckout } from "@/components/checkout/use-inline-checkout";
import { Price } from "@/components/store/price";
import { Button } from "@/components/ui/button";
import { langOf } from "@/lib/bn";
import { buttonStyleCss, styleCss, type TextStyle } from "@/lib/catalog/text-style";
import type { ProductVariant } from "@/lib/catalog/types";
import type { Paisa } from "@/lib/money";
import { addToCart } from "@/lib/stores/cart";
import { rememberViewed } from "@/lib/stores/lists";
import { takaOf, track } from "@/lib/tracking/data-layer";
import { showToast } from "@/lib/stores/toast";
import { discountPercent, formatBDT } from "@/lib/money";
import { buttonColors, buttonShape, defaultUiSettings, type UiSettings } from "@/lib/ui-settings/defaults";
import { cn } from "@/lib/utils";

type Flash = { variant_id: string; sale_price: Paisa; ends_at: string };

/** Reads optional package quantity stored in variant options._qty. */
function packageQtyOf(v: ProductVariant): number | null {
  const n = Number(v.options._qty);
  return Number.isInteger(n) && n >= 1 && n <= 1000 ? n : null;
}

export function PurchasePanel({
  productId,
  trackingId,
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
  description,
  detailsMobile = true,
  colors,
  priceStyle,
  packageHeadingStyle,
  orderButtonStyle,
  cartButtonStyle,
}: {
  productId: string;
  /** Short numeric id for analytics events (defaults to the product id). */
  trackingId?: string;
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
  /** The details tabs, placed by this layout underneath the purchase area. */
  details: ReactNode;
  /** Chat buttons shown under the price of a single-price product. */
  contact?: ReactNode;
  /** The product description, shown on mobile between the price and the buy buttons. */
  description?: ReactNode;
  /** Whether the details tabs show on mobile (they hold the description on desktop). */
  detailsMobile?: boolean;
  /** Owner-set colours and texts of the order and cart buttons (admin Settings). */
  colors?: Pick<UiSettings["buttons"], "order" | "shape" | "cart" | "orderLabel" | "cartLabel">;
  priceStyle?: TextStyle;
  packageHeadingStyle?: TextStyle;
  orderButtonStyle?: TextStyle;
  cartButtonStyle?: TextStyle;
}) {
  // Keys starting with "_" are package metadata (_note, _badge, _free_delivery, _qty), not choosable options.
  const optionKeys = useMemo(
    () => [...new Set(variants.flatMap((v) => Object.keys(v.options)))].filter((k) => !k.startsWith("_")),
    [variants],
  );
  const initial =
    variants.find((v) => v.is_default && v.available > 0) ?? variants.find((v) => v.available > 0) ?? variants[0];
  const [selected, setSelected] = useState<Record<string, string>>(initial?.options ?? {});
  const [pkgId, setPkgId] = useState<string | null>(null);
  /** True once the shopper pressed order/cart without choosing a package. */
  const [triedWithoutPackage, setTriedWithoutPackage] = useState(false);
  const packageBox = useRef<HTMLFieldSetElement>(null);
  const [added, setAdded] = useState(false);
  const { Form, load } = useInlineCheckout();
  const [ordering, setOrdering] = useState(false);
  const orderBox = useRef<HTMLElement>(null);
  const toForm = () => orderBox.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  useEffect(() => {
    if (ordering) toForm();
  }, [ordering]);
  const placed = useRef(false);
  useLayoutEffect(
    // The page stays in memory after leaving it: a finished order isn't shown again on return.
    () => () => {
      if (placed.current) setOrdering(false);
      placed.current = false;
    },
    [],
  );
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

  // Tells the page that the bar is up, so nothing ends up behind it (globals.css).
  const bar = showBar && !ordering;
  useEffect(() => {
    document.documentElement.toggleAttribute("data-buy-bar", bar);
    return () => document.documentElement.removeAttribute("data-buy-bar");
  }, [bar]);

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
      [
        {
          item_id: trackingId ?? productId,
          item_name: name,
          item_category: category,
          price: takaOf(price),
          quantity: 1,
        },
      ],
      {
        key: `view_item:${productId}`,
      },
    );
    // One view per product page, not per package change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productId]);

  const add = (thenCheckout: boolean) => {
    if (needsPackage) {
      // Nothing is chosen for the shopper: explain, and take them to the package list.
      setTriedWithoutPackage(true);
      packageBox.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      packageBox.current?.focus({ preventScroll: true });
      return;
    }
    if (!variant || available <= 0) return;
    if (thenCheckout) {
      // The form opens on this page; pressed again, it takes the shopper back to it.
      load({ variantId: variant.id, productId });
      setOrdering(true);
      toForm();
      return;
    }
    addToCart({ variantId: variant.id, productId, quantity: 1 });
    track(
      "add_to_cart",
      [
        {
          item_id: trackingId ?? productId,
          item_name: name,
          item_category: category,
          item_variant: variant.title,
          price: takaOf(price),
          quantity: 1,
        },
      ],
      { key: `add_to_cart:${variant.id}:${Date.now()}` },
    );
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
  };

  // The packages work like any radio group: one of them is in the tab order, the arrow keys move and choose.
  const firstPackage = variants.find((v) => v.available > 0)?.id;
  const onPackageKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const radios = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
    const at = radios.indexOf(document.activeElement as HTMLButtonElement);
    const next = radios[(at + step + radios.length) % radios.length];
    next?.focus();
    next?.click();
  };

  // Buttons stay pressable while a package is still to be chosen, so pressing them can explain what is missing.
  const unavailable = needsPackage ? false : !variant || available <= 0;
  const orderLabel = orderButtonStyle?.text || (colors ?? defaultUiSettings.buttons).orderLabel;
  const cartLabel = cartButtonStyle?.text || (colors ?? defaultUiSettings.buttons).cartLabel;
  const buyButtons = (
    <div ref={buttons} className="grid gap-3 pt-1">
      {needsPackage ? (
        <p
          lang="bn"
          role={triedWithoutPackage ? "alert" : "status"}
          className={cn(
            "font-sans text-sm font-medium",
            triedWithoutPackage ? "text-destructive" : "text-muted-foreground",
          )}
        >
          অর্ডার করার আগে একটি প্যাকেজ নির্বাচন করুন।
        </p>
      ) : null}
      {orderButtonStyle?.hidden ? null : (
        <Button
          size="lg"
          variant="accent"
          lang={langOf(orderLabel)}
          className="pbtn shine min-h-12 w-full rounded-xl font-sans text-base font-bold transition-transform active:scale-[0.98]"
          style={{ ...buttonColors(colors?.order), ...buttonShape(colors?.shape), ...buttonStyleCss(orderButtonStyle) }}
          disabled={unavailable}
          onClick={() => add(true)}
        >
          <ShoppingBag /> {orderLabel}
        </Button>
      )}
      {cartButtonStyle?.hidden || !cartLabel ? null : (
        <Button
          size="lg"
          variant="outline"
          lang={langOf(cartLabel)}
          className="pbtn min-h-12 w-full rounded-xl border-2 border-primary font-sans text-base font-semibold text-primary transition-transform hover:bg-primary/5 active:scale-[0.98]"
          style={{ ...buttonColors(colors?.cart), ...buttonShape(colors?.shape), ...buttonStyleCss(cartButtonStyle) }}
          disabled={unavailable}
          onClick={() => add(false)}
        >
          {added ? (
            <>
              <Check className="animate-pop" /> কার্টে যোগ হয়েছে
            </>
          ) : (
            cartLabel
          )}
        </Button>
      )}
      {/* WhatsApp, Messenger, Call: below the buy buttons. Package products keep floating icons on desktop. */}
      {contact ? packageSelect ? <div className="grid gap-3 lg:hidden">{contact}</div> : contact : null}
    </div>
  );

  // No price is shown until a package is chosen: not the cheapest, not a default one.
  const priceBlock = priceStyle?.hidden ? null : needsPackage ? (
    <p lang="bn" className="font-sans text-lg font-semibold text-muted-foreground sm:text-xl">
      প্যাকেজ নির্বাচন করুন
    </p>
  ) : (
    <Price price={price} compareAt={compareAt} size="lg" textStyle={priceStyle} />
  );

  /**
   * Layout order on mobile (flex-style order on one column):
   * - Regular: Image -> Name + Price (one row, wraps) -> Options -> Description -> Details (পণ্যের বিস্তারিত) -> Buy, Cart, WhatsApp, Messenger, Call
   * - Package: Image -> Name -> Description -> Package selector -> Details -> Price + the same buttons
   * Desktop keeps the two-column grid: image left; name, price/packages and the buttons right.
   */
  return (
    <div
      className={cn(
        "grid gap-5 font-sans lg:grid-cols-[minmax(0,5.2fr)_minmax(0,4.8fr)] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-10 lg:gap-y-4 lg:pl-4 xl:pl-6",
        packageSelect && "lg:pr-12 xl:pr-8",
      )}
    >
      {/* Product image gallery: first on mobile, left column on desktop */}
      <div className="order-1 min-w-0 lg:col-start-1 lg:row-span-3 lg:row-start-1">{gallery}</div>

      {/* Name (+ price beside it on mobile for regular products; the row wraps when the name is long) */}
      <div className="order-2 flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1 bg-transparent lg:col-start-2 lg:row-start-1 lg:block">
        {heading}
        {!packageSelect && priceBlock ? <div className="t-amount shrink-0 lg:hidden">{priceBlock}</div> : null}
      </div>

      {/* Description: mobile only, before the buttons (desktop shows it in the details tabs) */}
      {description ? (
        <div className={cn("min-w-0 lg:hidden", packageSelect ? "order-3" : "order-[4]")}>{description}</div>
      ) : null}

      {/* Single-price: Price + Contact Buttons + Variant Options */}
      {!packageSelect ? (
        <div className="order-3 min-w-0 space-y-4 lg:col-start-2 lg:row-start-2">
          {priceBlock ? <div className="t-amount max-lg:hidden">{priceBlock}</div> : null}
          {variant?.options._free_delivery === "1" ? (
            <p
              lang="bn"
              className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900"
            >
              <Truck className="size-3.5" aria-hidden="true" />
              ফ্রি ডেলিভারি
            </p>
          ) : null}
          {optionKeys.map((key) => {
            const values = [...new Set(variants.map((v) => v.options[key]).filter(Boolean))];
            return (
              <fieldset key={key}>
                <legend className="mb-2 text-sm font-semibold sm:text-base">
                  {key}: <span className="font-normal text-muted-foreground">{selected[key]}</span>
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
                          "min-w-12 rounded-lg border px-4 py-2 text-sm transition-all duration-200 active:scale-95 sm:text-base",
                          selected[key] === val
                            ? "border-primary bg-primary font-semibold text-primary-foreground shadow-sm"
                            : "border-input bg-card hover:border-foreground",
                          out && "text-muted-foreground line-through decoration-1",
                        )}
                      >
                        {val}
                        {out ? <span className="sr-only"> (out of stock)</span> : null}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
        </div>
      ) : (
        /* Package-based: Package selector directly below name on both desktop and mobile */
        <fieldset
          ref={packageBox}
          tabIndex={-1}
          lang={langOf(packageHeadingStyle?.text || "প্যাকেজ")}
          className={cn(
            "order-[4] min-w-0 rounded-xl border bg-card p-4 shadow-xs outline-none sm:p-5 lg:col-start-2 lg:row-start-2",
            needsPackage && triedWithoutPackage && "border-destructive ring-2 ring-destructive/30",
          )}
        >
          {packageHeadingStyle?.hidden ? null : (
            <legend
              className={cn(
                "px-1 font-sans text-base sm:text-lg",
                packageHeadingStyle?.bold === undefined ? "font-bold" : "",
                packageHeadingStyle?.color ? "" : "text-foreground",
              )}
              style={styleCss(packageHeadingStyle)}
            >
              {packageHeadingStyle?.text || "প্যাকেজ নির্বাচন করুন *"}
            </legend>
          )}
          <div
            className="mt-1 grid gap-3"
            role="radiogroup"
            aria-label={packageHeadingStyle?.text || "প্যাকেজ নির্বাচন করুন"}
            onKeyDown={onPackageKey}
          >
            {variants.map((v) => {
              const on = v.id === pkgId;
              const out = v.available <= 0;
              const qty = packageQtyOf(v);
              const perUnit = qty && qty > 1 ? Math.round(v.price / qty) : null;
              const off =
                v.compare_at_price && v.compare_at_price > v.price ? discountPercent(v.compare_at_price, v.price) : 0;
              return (
                <button
                  key={v.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  tabIndex={on || (!variant && v.id === firstPackage) ? 0 : -1}
                  disabled={out}
                  onClick={() => setPkgId(v.id)}
                  className={cn(
                    "relative flex items-center justify-between gap-3 rounded-xl border-2 p-3.5 text-left transition-all disabled:opacity-50 sm:p-4",
                    on ? "border-primary bg-primary/5 shadow-xs" : "border-input hover:border-primary/45",
                  )}
                >
                  <span className="flex min-w-0 items-start gap-2.5">
                    <span
                      className={cn(
                        "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2",
                        on ? "border-primary bg-primary text-primary-foreground" : "border-input",
                      )}
                      aria-hidden="true"
                    >
                      {on ? <Check className="size-3" /> : null}
                    </span>
                    <span className="flex min-w-0 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-1.5">
                        <span className="font-sans text-sm leading-snug font-semibold text-foreground sm:text-base">
                          {out ? `${v.title} (স্টক শেষ)` : v.title}
                        </span>
                        {qty && qty > 1 ? (
                          <span className="tabular rounded-md bg-secondary px-2 py-0.5 text-xs font-semibold text-foreground">
                            {qty} পিস
                          </span>
                        ) : null}
                      </span>
                      {v.options._note ? (
                        <span className="text-xs leading-relaxed text-foreground/75 sm:text-sm">{v.options._note}</span>
                      ) : null}
                      <span className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        {v.options._free_delivery === "1" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
                            <Truck className="size-3.5" aria-hidden="true" />
                            ফ্রি ডেলিভারি
                          </span>
                        ) : null}
                        {v.options._badge ? (
                          <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-foreground">
                            {v.options._badge}
                          </span>
                        ) : null}
                        {off > 0 ? (
                          <span className="tabular rounded-full bg-sale/10 px-2 py-0.5 text-xs font-semibold text-sale">
                            -{off}%
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="tabular block font-sans text-base font-bold text-primary sm:text-lg">
                      {formatBDT(v.price)}
                    </span>
                    {v.compare_at_price && v.compare_at_price > v.price ? (
                      <span className="tabular block text-xs text-muted-foreground line-through sm:text-sm">
                        {formatBDT(v.compare_at_price)}
                      </span>
                    ) : null}
                    {perUnit ? (
                      <span className="tabular block text-xs font-medium text-foreground/70">
                        {formatBDT(perUnit)}/পিস
                      </span>
                    ) : null}
                  </span>
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Buy Buttons (plus Selected Price for package products) */}
      <div className="order-[6] min-w-0 space-y-3 lg:col-start-2 lg:row-start-3">
        {packageSelect && priceBlock ? <div className="t-amount">{priceBlock}</div> : null}
        {buyButtons}
      </div>

      {/* The order form, right under the buttons */}
      {ordering && variant ? (
        <section
          ref={orderBox}
          lang="bn"
          aria-label="চেকআউট"
          className="order-[7] min-h-dvh min-w-0 scroll-mt-20 border-t pt-5 lg:col-span-2 lg:col-start-1 lg:row-start-4 lg:scroll-mt-28"
        >
          <h2 className="mb-4 font-sans text-2xl font-bold">চেকআউট</h2>
          {Form ? (
            <Form variantId={variant.id} onPlaced={() => (placed.current = true)} />
          ) : (
            <div className="h-[32rem] animate-pulse rounded-lg bg-secondary" aria-busy="true" />
          )}
        </section>
      ) : null}

      {/* Product Details Tabs */}
      <div
        className={cn(
          "order-[5] min-w-0 lg:col-span-2 lg:col-start-1 lg:mt-4",
          ordering ? "lg:row-start-5" : "lg:row-start-4",
          !detailsMobile && "max-lg:hidden",
        )}
      >
        {details}
      </div>

      {/* Sticky Mobile Buy Bar */}
      <div
        className={cn(
          "fixed inset-x-0 bottom-16 z-30 border-t bg-background/95 px-4 py-3 shadow-[0_-12px_30px_-18px_rgb(0_60_38/0.5)] backdrop-blur transition-transform duration-300 md:bottom-0 lg:hidden",
          bar ? "translate-y-0" : "pointer-events-none translate-y-[150%]",
        )}
        aria-hidden={!bar}
      >
        <div className={cn("mx-auto flex max-w-xl items-center gap-3", packageSelect && "pr-14")}>
          <div className="min-w-0 flex-1">
            <p className="truncate font-sans text-sm font-medium">{name}</p>
            <p className="tabular font-sans text-sm font-bold">
              {needsPackage ? "প্যাকেজ নির্বাচন করুন" : formatBDT(price)}
            </p>
          </div>
          <Button
            size="lg"
            className="rounded-full font-sans font-bold"
            disabled={unavailable}
            variant="accent"
            lang={langOf(orderLabel)}
            tabIndex={bar ? 0 : -1}
            onClick={() => add(true)}
            style={buttonColors(colors?.order)}
          >
            <ShoppingBag /> {orderLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
