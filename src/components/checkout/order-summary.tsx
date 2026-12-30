import { Minus, Plus, Trash2 } from "lucide-react";
import Image from "next/image";
import { bnPlace } from "@/lib/bd-locations-bn";
import { bnNum } from "@/lib/bn";
import type { Quote } from "@/lib/checkout/types";
import { mediaUrl } from "@/lib/media";
import { areaText, rawText, textOf, type LandingTexts } from "@/lib/landing/texts";
import { formatBDT } from "@/lib/money";
import { MAX_QTY } from "@/lib/stores/cart";
import { cn } from "@/lib/utils";
import { defaultUiSettings, fillTemplate } from "@/lib/ui-settings/defaults";

export function OrderSummary({
  quote,
  items,
  pending,
  failed,
  onQuantity,
  onRemove,
  freeText,
  deliveryTime = defaultUiSettings.texts.deliveryTime,
  texts,
  shownName,
}: {
  /** A landing page's own wording, and its own name for the product. */
  texts?: LandingTexts;
  shownName?: string;
  /** Wording of the delivery time line, from admin Settings ({min} and {max} are filled in). */
  deliveryTime?: string;
  quote: Quote | null;
  /** Said instead of a charge of zero. Empty: the charge is left out. */
  freeText?: string;
  /** What the shopper has chosen right now. Lines show this at once; the server's answer follows. */
  items?: { variant_id: string; quantity: number; landing?: string; pack?: string }[];
  pending?: boolean;
  /** The total couldn't be loaded; it is being asked for again. */
  failed?: boolean;
  /** When given, each line gets − / + buttons; the totals are re-quoted by the server. */
  onQuantity?: (variantId: string, quantity: number) => void;
  /** When given, each line gets a delete button. */
  onRemove?: (variantId: string) => void;
}) {
  if (!quote)
    return (
      <div
        key="waiting"
        className="grid animate-pulse place-items-center rounded-lg bg-secondary p-4"
        // About as tall as the list and the totals that take its place, so nothing below moves when they arrive.
        style={{ minHeight: 96 * (items?.length || 1) + 124 }}
        aria-busy="true"
      >
        <p role="status" className="text-center text-sm">
          {failed ? textOf(texts, "msg_loading_total") : null}
        </p>
      </div>
    );
  const hasZone = !!quote.zone;
  const area = !quote.zone ? "" : areaText(texts, quote.zone.code, bnPlace(quote.zone.name));
  const quantityText = rawText(texts, "sum_quantity");
  const subtotalText = textOf(texts, "sum_subtotal");
  const free = freeText ?? textOf(texts, "sum_free");
  const offer = textOf(texts, "sum_offer");
  // Show a changed quantity and its price at once (display only; the database re-quotes and decides the real total).
  const want = new Map(items?.map((i) => [i.variant_id, i.quantity]));
  const lines = quote.lines
    .filter((l) => !items || want.has(l.variant_id))
    .map((l) => {
      const quantity = want.get(l.variant_id) ?? l.quantity;
      return {
        ...l,
        name: shownName ?? l.name,
        quantity,
        line_total: quantity === l.quantity ? l.line_total : l.unit_price * quantity,
      };
    });
  const stale = lines.some((l) => l.quantity !== quote.lines.find((q) => q.variant_id === l.variant_id)?.quantity);
  const subtotal = stale ? lines.reduce((n, l) => n + l.line_total, 0) : quote.subtotal;
  const total = stale ? Math.max(0, subtotal - quote.discount + quote.delivery_fee) : quote.total;
  return (
    <div key="summary" className="space-y-4" aria-busy={pending}>
      <ul className="divide-y">
        {lines.map((l) => {
          const src = mediaUrl(l.image_path);
          return (
            <li key={l.variant_id} className="flex gap-3 py-4 first:pt-0">
              <div className="relative size-20 shrink-0 overflow-hidden rounded-md border bg-secondary">
                {src ? <Image src={src} alt="" fill sizes="80px" className="object-cover" /> : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm">
                <p data-lp="co_product" className="font-semibold sm:line-clamp-2">
                  {l.name}
                </p>
                {l.variant_title && l.variant_title !== "Default" ? (
                  <p className="text-muted-foreground">{l.variant_title}</p>
                ) : null}
                <p className="font-bold text-primary tabular-nums">{formatBDT(l.line_total)}</p>
                {!onQuantity && quantityText ? (
                  <p data-lp="sum_quantity" className="text-muted-foreground">
                    {textOf(texts, "sum_quantity", { quantity: bnNum(l.quantity) })}
                  </p>
                ) : null}
              </div>
              {onQuantity || onRemove ? (
                <div className="flex shrink-0 flex-col items-end justify-between gap-2">
                  {onRemove ? (
                    <button
                      type="button"
                      aria-label={`${l.name}: সরিয়ে ফেলুন`}
                      className="-mt-2 -mr-2 grid size-9 place-items-center rounded-md text-destructive hover:opacity-70 disabled:opacity-40"
                      disabled={pending}
                      onClick={() => onRemove(l.variant_id)}
                    >
                      <Trash2 className="size-4" aria-hidden />
                    </button>
                  ) : (
                    <span />
                  )}
                  {onQuantity ? (
                    <div
                      className="inline-flex items-center rounded-md border"
                      role="group"
                      aria-label={`${l.name}: পরিমাণ`}
                    >
                      <button
                        type="button"
                        aria-label="পরিমাণ কমান"
                        className="grid size-10 place-items-center rounded-l-md hover:bg-secondary disabled:opacity-40"
                        disabled={l.quantity <= 1}
                        onClick={() => onQuantity(l.variant_id, l.quantity - 1)}
                      >
                        <Minus className="size-4" aria-hidden />
                      </button>
                      <span className="min-w-8 text-center font-medium tabular-nums" aria-live="polite">
                        {bnNum(l.quantity)}
                      </span>
                      <button
                        type="button"
                        aria-label="পরিমাণ বাড়ান"
                        className="grid size-10 place-items-center rounded-r-md hover:bg-secondary disabled:opacity-40"
                        disabled={l.quantity >= MAX_QTY}
                        onClick={() => onQuantity(l.variant_id, l.quantity + 1)}
                      >
                        <Plus className="size-4" aria-hidden />
                      </button>
                    </div>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <dl lang="bn" className="space-y-1.5 border-t pt-3 text-sm">
        {subtotalText ? (
          <div data-lp="sum_subtotal" className="flex justify-between">
            <dt>{subtotalText}</dt>
            <dd className="tabular-nums">{formatBDT(subtotal)}</dd>
          </div>
        ) : null}
        {quote.discount > 0 ? (
          <div data-lp="sum_discount" className="flex justify-between text-success">
            <dt>
              {textOf(texts, "sum_discount")}
              {quote.coupon ? ` (${quote.coupon.code})` : ""}
            </dt>
            <dd className="tabular-nums">-{formatBDT(quote.discount)}</dd>
          </div>
        ) : null}
        <div className="flex flex-wrap justify-between gap-y-1.5">
          {hasZone && quote.delivery_fee === 0 && !free ? null : (
            <>
              <dt data-lp="sum_delivery">{textOf(texts, "sum_delivery", { area })}</dt>
              <dd
                data-lp={!hasZone ? "sum_choose_area" : quote.delivery_fee === 0 ? "sum_free" : "sum_delivery"}
                className={cn("tabular-nums", hasZone && quote.delivery_fee === 0 && "font-semibold text-success")}
              >
                {!hasZone
                  ? textOf(texts, "sum_choose_area")
                  : quote.delivery_fee === 0
                    ? `${free} ${formatBDT(0)}`
                    : formatBDT(quote.delivery_fee)}
              </dd>
            </>
          )}
          {hasZone && quote.free_delivery_offer && freeText === undefined && offer ? (
            <dd data-lp="sum_offer" className="w-full text-xs font-medium text-success">
              {offer}
            </dd>
          ) : null}
          {hasZone && deliveryTime.trim() ? (
            <dd data-lp="sum_time" className="w-full text-xs text-muted-foreground">
              {fillTemplate(deliveryTime, { min: bnNum(quote.zone!.min_days), max: bnNum(quote.zone!.max_days) })}
            </dd>
          ) : null}
        </div>
        <div data-lp="sum_total" className="flex justify-between border-t pt-2 text-base font-bold">
          <dt>{textOf(texts, "sum_total")}</dt>
          <dd className="tabular-nums">{formatBDT(total)}</dd>
        </div>
      </dl>
    </div>
  );
}
