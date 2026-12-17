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
}: {
  quote: Quote | null;
  pending?: boolean;
  /** When given, each line gets − / + buttons; the totals are re-quoted by the server. */
  onQuantity?: (variantId: string, quantity: number) => void;
}) {
  if (!quote) return <div className="h-40 animate-pulse rounded-lg bg-secondary" aria-busy="true" />;
  const hasZone = !!quote.zone;
  return (
    <div className="space-y-4" aria-busy={pending}>
      <ul className="divide-y">
        {quote.lines.map((l) => {
          const src = mediaUrl(l.image_path);
          return (
            <li key={l.variant_id} className="flex gap-3 py-3 first:pt-0">
              <div className="relative size-14 shrink-0 overflow-hidden rounded-md border bg-secondary">
                {src ? <Image src={src} alt="" fill sizes="56px" className="object-cover" /> : null}
                <span className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-primary text-[11px] text-primary-foreground">
                  {bnNum(l.quantity)}
                </span>
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="line-clamp-2 font-medium">{l.name}</p>
                {l.variant_title && l.variant_title !== "Default" ? (
                  <p className="text-muted-foreground">{l.variant_title}</p>
                ) : null}
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <p className="text-sm font-medium tabular-nums">{formatBDT(l.line_total)}</p>
                {onQuantity ? (
                  <div className="inline-flex items-center rounded-md border" role="group" aria-label="পরিমাণ">
                    <button
                      type="button"
                      aria-label="পরিমাণ কমান"
                      className="grid size-7 place-items-center text-base hover:bg-secondary disabled:opacity-40"
                      disabled={pending || l.quantity <= 1}
                      onClick={() => onQuantity(l.variant_id, l.quantity - 1)}
                    >
                      −
                    </button>
                    <span className="min-w-6 text-center text-sm tabular-nums">{bnNum(l.quantity)}</span>
                    <button
                      type="button"
                      aria-label="পরিমাণ বাড়ান"
                      className="grid size-7 place-items-center text-base hover:bg-secondary disabled:opacity-40"
                      disabled={pending}
                      onClick={() => onQuantity(l.variant_id, l.quantity + 1)}
                    >
                      +
                    </button>
                  </div>
                ) : null}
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
          <dt>মোট</dt>
          <dd className="tabular-nums">{formatBDT(quote.total)}</dd>
        </div>
      </dl>
    </div>
  );
}
