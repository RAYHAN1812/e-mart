"use client";
import { Minus, Plus, Trash2, Truck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSyncExternalStore } from "react";
import { useQuote } from "@/components/checkout/use-quote";
import { Button } from "@/components/ui/button";
import { bnNum } from "@/lib/bn";
import { quoteErrorText } from "@/lib/checkout/messages";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { cartStore, MAX_QTY, setQuantity } from "@/lib/stores/cart";

const subscribeNoop = () => () => {};

export function CartView({ emptyText = "আপনার কার্ট খালি।" }: { emptyText?: string }) {
  const lines = cartStore.use();
  const hydrated = useSyncExternalStore(
    subscribeNoop,
    () => true,
    () => false,
  );
  const { quote, quoting: pending } = useQuote(
    JSON.stringify(lines.map((l) => ({ variant_id: l.variantId, quantity: l.quantity }))),
  );

  // About as tall as a cart with one product: stacked on phones, side by side on wide screens.
  if (!hydrated) return <div key="waiting" className="h-96 animate-pulse rounded-lg bg-secondary lg:h-52" />;
  if (!lines.length)
    return (
      <div key="empty" className="rounded-lg border bg-card p-10 text-center">
        {emptyText ? <p className="text-lg font-medium">{emptyText}</p> : null}
        <p className="mt-1 text-sm text-muted-foreground">কার্টে যোগ করা পণ্য এখানে দেখা যাবে।</p>
        <Button asChild className="mt-5">
          <Link href="/products">কেনাকাটা শুরু করুন</Link>
        </Button>
      </div>
    );

  const errorFor = (variantId: string) => quote?.errors.find((e) => e.variant_id === variantId);
  const byVariant = new Map(quote?.lines.map((l) => [l.variant_id, l]));
  // Price changes show at once from the unit prices; the database's own quote follows and decides the real total.
  const localSubtotal = lines.every((l) => byVariant.has(l.variantId))
    ? lines.reduce((n, l) => n + byVariant.get(l.variantId)!.unit_price * l.quantity, 0)
    : null;
  const blocking = quote?.errors.filter((e) => e.code !== "no_delivery_zone") ?? [];

  return (
    <div key="cart" className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
      <ul className="divide-y rounded-lg border bg-card" aria-busy={pending}>
        {lines.map((l) => {
          const q = byVariant.get(l.variantId);
          const err = errorFor(l.variantId);
          const src = mediaUrl(q?.image_path);
          return (
            <li key={l.variantId} className="flex gap-3 p-3 sm:gap-4 sm:p-4">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-md border bg-secondary sm:size-24">
                {src ? <Image src={src} alt="" fill sizes="96px" className="object-cover" /> : null}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                {q || err ? (
                  <p className="font-medium sm:line-clamp-2">{q?.name ?? "এই পণ্যটি পাওয়া যাচ্ছে না"}</p>
                ) : (
                  // The name and price arrive a moment later: their lines are kept free so the buttons don't move.
                  <div className="space-y-1" aria-hidden="true">
                    <p className="h-12 animate-pulse rounded bg-secondary sm:h-6" />
                    <p className="h-5 w-24 animate-pulse rounded bg-secondary" />
                  </div>
                )}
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
                      ? ` (${bnNum(err.available)}টি আছে)`
                      : ""}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-1">
                  <div
                    role="group"
                    aria-label={q ? `${q.name}: পরিমাণ` : "পরিমাণ"}
                    className="inline-flex items-center rounded-md border"
                  >
                    <button
                      type="button"
                      className="grid size-10 place-items-center hover:bg-secondary disabled:opacity-40"
                      aria-label="কমান"
                      disabled={l.quantity <= 1}
                      onClick={() => setQuantity(l.variantId, l.quantity - 1)}
                    >
                      <Minus className="size-4" />
                    </button>
                    <span className="w-9 text-center text-sm tabular-nums" aria-live="polite">
                      {bnNum(l.quantity)}
                    </span>
                    <button
                      type="button"
                      className="grid size-10 place-items-center hover:bg-secondary disabled:opacity-40"
                      aria-label="বাড়ান"
                      disabled={l.quantity >= MAX_QTY}
                      onClick={() => setQuantity(l.variantId, l.quantity + 1)}
                    >
                      <Plus className="size-4" />
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label={q ? `${q.name}: সরান` : undefined}
                    className="inline-flex min-h-10 items-center gap-1 text-sm text-muted-foreground hover:text-destructive"
                    onClick={() => setQuantity(l.variantId, 0)}
                  >
                    <Trash2 className="size-4" aria-hidden /> সরান
                  </button>
                </div>
              </div>
              <p className="min-w-13 text-right font-semibold tabular-nums">
                {q ? formatBDT(q.unit_price * l.quantity) : ""}
              </p>
            </li>
          );
        })}
      </ul>
      <aside className="space-y-3 rounded-lg border bg-card p-4 lg:sticky lg:top-24 lg:self-start">
        <div className="flex justify-between text-base">
          <span>সাবটোটাল ({bnNum(lines.reduce((n, l) => n + l.quantity, 0))}টি পণ্য)</span>
          <span className="font-bold tabular-nums">{quote ? formatBDT(localSubtotal ?? quote.subtotal) : "…"}</span>
        </div>
        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Truck className="mt-0.5 size-4 shrink-0" aria-hidden />
          আপনার জেলা ও এলাকা অনুযায়ী ডেলিভারি চার্জ চেকআউটে হিসাব হবে।
        </p>
        <Button asChild variant="accent" size="lg" className="w-full font-bold" aria-disabled={blocking.length > 0}>
          <Link href={blocking.length ? "#" : "/checkout"}>চেকআউট করুন</Link>
        </Button>
        {blocking.length ? <p className="text-sm text-destructive">{quoteErrorText[blocking[0].code]}</p> : null}
        <Link href="/products" className="block text-center text-sm text-primary hover:underline">
          কেনাকাটা চালিয়ে যান
        </Link>
      </aside>
    </div>
  );
}
