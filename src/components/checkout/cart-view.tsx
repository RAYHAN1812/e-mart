"use client";
import { Minus, Plus, Trash2, Truck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useState, useSyncExternalStore, useTransition } from "react";
import { quoteAction } from "@/app/(store)/checkout/actions";
import { Button } from "@/components/ui/button";
import { bnNum, countOf } from "@/lib/bn";
import { quoteErrorText } from "@/lib/checkout/schema";
import type { Quote } from "@/lib/checkout/types";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { cartStore, MAX_QTY, setQuantity } from "@/lib/stores/cart";

const subscribeNoop = () => () => {};

export function CartView() {
  const lines = cartStore.use();
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const [quote, setQuote] = useState<Quote | null>(null);
  const [pending, start] = useTransition();
  const key = JSON.stringify(lines.map((l) => [l.variantId, l.quantity]));

  useEffect(() => {
    const items = (JSON.parse(key) as [string, number][]).map(([variant_id, quantity]) => ({ variant_id, quantity }));
    if (!items.length) return;
    start(async () => setQuote(await quoteAction(items, "", "")));
  }, [key]);

  if (!hydrated) return <div className="h-64 animate-pulse rounded-lg bg-secondary" />;
  if (!lines.length)
    return (
      <div className="rounded-lg border bg-card p-10 text-center">
        <p className="text-lg font-medium">Your cart is empty.</p>
        <p className="mt-1 text-sm text-muted-foreground">Products you add to the cart will show here.</p>
        <Button asChild className="mt-5">
          <Link href="/products">Start shopping</Link>
        </Button>
      </div>
    );

  const errorFor = (variantId: string) => quote?.errors.find((e) => e.variant_id === variantId);
  const byVariant = new Map(quote?.lines.map((l) => [l.variant_id, l]));
  const blocking = quote?.errors.filter((e) => e.code !== "no_delivery_zone") ?? [];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
      <ul className="divide-y rounded-lg border bg-card" aria-busy={pending}>
        {lines.map((l) => {
          const q = byVariant.get(l.variantId);
          const err = errorFor(l.variantId);
          const src = mediaUrl(q?.image_path);
          return (
            <li key={l.variantId} className="flex gap-4 p-4">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-md border bg-secondary sm:size-24">
                {src ? <Image src={src} alt="" fill sizes="96px" className="object-cover" /> : null}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="line-clamp-2 font-medium">{q?.name ?? (err ? "This product is unavailable" : "…")}</p>
                {q?.variant_title && q.variant_title !== "Default" ? (
                  <p className="text-sm text-muted-foreground">{q.variant_title}</p>
                ) : null}
                {q ? (
                  <p className="text-sm">
                    <span className="font-semibold">{formatBDT(q.unit_price)}</span>
                    {q.regular_price > q.unit_price ? (
                      <span className="ml-2 text-muted-foreground line-through">{formatBDT(q.regular_price)}</span>
                    ) : null}
                  </p>
                ) : null}
                {err ? (
                  <p className="text-sm text-destructive">
                    {quoteErrorText[err.code]}
                    {err.code === "insufficient_stock" && err.available != null
                      ? ` (${bnNum(err.available)} available)`
                      : ""}
                  </p>
                ) : null}
                <div className="flex items-center gap-3 pt-1">
                  <div className="inline-flex items-center rounded-md border">
                    <button
                      type="button"
                      className="grid size-9 place-items-center hover:bg-secondary"
                      aria-label="Decrease"
                      onClick={() => setQuantity(l.variantId, l.quantity - 1)}
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-9 text-center text-sm tabular-nums" aria-live="polite">
                      {bnNum(l.quantity)}
                    </span>
                    <button
                      type="button"
                      className="grid size-9 place-items-center hover:bg-secondary disabled:opacity-40"
                      aria-label="Increase"
                      disabled={l.quantity >= MAX_QTY}
                      onClick={() => setQuantity(l.variantId, l.quantity + 1)}
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-destructive"
                    onClick={() => setQuantity(l.variantId, 0)}
                  >
                    <Trash2 className="size-4" aria-hidden /> Remove
                  </button>
                </div>
              </div>
              <p className="font-semibold tabular-nums">{q ? formatBDT(q.line_total) : ""}</p>
            </li>
          );
        })}
      </ul>
      <aside className="space-y-3 rounded-lg border bg-card p-4 lg:sticky lg:top-24 lg:self-start">
        <div className="flex justify-between text-base">
          <span>Subtotal ({countOf(lines.reduce((n, l) => n + l.quantity, 0), "item")})</span>
          <span className="font-bold tabular-nums">{quote ? formatBDT(quote.subtotal) : "…"}</span>
        </div>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Truck className="mt-0.5 size-4 shrink-0" aria-hidden />
          Delivery charge is calculated at checkout from your district and area.
        </p>
        <Button asChild variant="accent" size="lg" className="w-full font-bold" aria-disabled={blocking.length > 0}>
          <Link href={blocking.length ? "#" : "/checkout"}>Checkout</Link>
        </Button>
        {blocking.length ? <p className="text-sm text-destructive">{quoteErrorText[blocking[0].code]}</p> : null}
        <Link href="/products" className="block text-center text-sm text-primary hover:underline">
          Continue shopping
        </Link>
      </aside>
    </div>
  );
}
