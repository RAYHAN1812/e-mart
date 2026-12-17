import { Minus, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { bnNum } from "@/lib/bn";
import type { Quote } from "@/lib/checkout/types";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";

/** Delivery zone names come from the database in English; show them in Bangla. */
const zoneNames: Record<string, string> = {
  "Inside Dhaka city": "ঢাকা সিটির ভেতরে",
  "Dhaka suburbs": "ঢাকার আশেপাশে",
  "Outside Dhaka": "ঢাকার বাইরে",
};
const zoneName = (n: string) => zoneNames[n] ?? n;

export function OrderSummary({
  quote,
  pending,
  onQuantity,
  onRemove,
}: {
  quote: Quote | null;
  pending?: boolean;
  /** When given, each line gets − / + buttons; the totals are re-quoted by the server. */
  onQuantity?: (variantId: string, quantity: number) => void;
  /** When given, each line gets a delete button. */
  onRemove?: (variantId: string) => void;
}) {
  if (!quote) return <div className="h-40 animate-pulse rounded-lg bg-secondary" aria-busy="true" />;
  const hasZone = !!quote.zone;
  return (
    <div className="space-y-4" aria-busy={pending}>
      <ul className="divide-y">
        {quote.lines.map((l) => {
          const src = mediaUrl(l.image_path);
          return (
            <li key={l.variant_id} className="flex gap-3 py-4 first:pt-0">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-md border bg-secondary">
                {src ? <Image src={src} alt="" fill sizes="80px" className="object-cover" /> : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="line-clamp-2 font-semibold">{l.name}</p>
                  {onRemove ? (
                    <button
                      type="button"
                      aria-label="সরিয়ে ফেলুন"
                      className="shrink-0 text-destructive hover:opacity-70 disabled:opacity-40"
                      disabled={pending}
                      onClick={() => onRemove(l.variant_id)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  ) : null}
                </div>
                {l.variant_title && l.variant_title !== "Default" ? (
                  <p className="text-muted-foreground">{l.variant_title}</p>
                ) : null}
                <p className="font-bold text-primary tabular-nums">{formatBDT(l.line_total)}</p>
                {onQuantity ? (
                  <div className="inline-flex items-center gap-3" role="group" aria-label="পরিমাণ">
                    <button
                      type="button"
                      aria-label="পরিমাণ কমান"
                      className="grid size-7 place-items-center rounded hover:bg-secondary disabled:opacity-40"
                      disabled={pending || l.quantity <= 1}
                      onClick={() => onQuantity(l.variant_id, l.quantity - 1)}
                    >
                      <Minus className="size-4" aria-hidden />
                    </button>
                    <span className="min-w-4 text-center font-medium tabular-nums">{bnNum(l.quantity)}</span>
                    <button
                      type="button"
                      aria-label="পরিমাণ বাড়ান"
                      className="grid size-7 place-items-center rounded hover:bg-secondary disabled:opacity-40"
                      disabled={pending}
                      onClick={() => onQuantity(l.variant_id, l.quantity + 1)}
                    >
                      <Plus className="size-4" aria-hidden />
                    </button>
                  </div>
                ) : (
                  <p className="text-muted-foreground">পরিমাণ: {bnNum(l.quantity)}</p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <dl className="space-y-1.5 border-t pt-3 text-sm">
        <div className="flex justify-between">
          <dt>সাবটোটাল</dt>
          <dd className="tabular-nums">{formatBDT(quote.subtotal)}</dd>
        </div>
        {quote.discount > 0 ? (
          <div className="flex justify-between text-success">
            <dt>ছাড়{quote.coupon ? ` (${quote.coupon.code})` : ""}</dt>
            <dd className="tabular-nums">-{formatBDT(quote.discount)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between">
          <dt>ডেলিভারি চার্জ{hasZone ? ` (${zoneName(quote.zone!.name)})` : ""}</dt>
          <dd className="tabular-nums">
            {hasZone ? (quote.delivery_fee === 0 ? "ফ্রি" : formatBDT(quote.delivery_fee)) : "জেলা নির্বাচন করুন"}
          </dd>
        </div>
        {hasZone && quote.free_delivery_offer ? (
          <p className="text-xs font-medium text-success">ফ্রি ডেলিভারি অফার প্রযোজ্য</p>
        ) : null}
        {hasZone ? (
          <p className="text-xs text-muted-foreground">
            ডেলিভারি সময়: {bnNum(quote.zone!.min_days)}–{bnNum(quote.zone!.max_days)} দিন
          </p>
        ) : null}
        <div className="flex justify-between border-t pt-2 text-base font-bold">
          <dt>সর্বমোট</dt>
          <dd className="tabular-nums">{formatBDT(quote.total)}</dd>
        </div>
      </dl>
    </div>
  );
}
