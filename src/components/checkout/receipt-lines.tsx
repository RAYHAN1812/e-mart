import { bnNum } from "@/lib/bn";
import type { Receipt } from "@/lib/checkout/types";
import { textOf, type LandingTexts } from "@/lib/landing/texts";
import { formatBDT } from "@/lib/money";

/** The products and amounts of a saved order. */
export function ReceiptLines({
  receipt: r,
  payment,
  texts,
  shownName,
}: {
  receipt: Receipt;
  payment?: string;
  /** A landing page's own wording, and its own name for the product. */
  texts?: LandingTexts;
  shownName?: string;
}) {
  const subtotal = textOf(texts, "sum_subtotal");
  return (
    <>
      <ul className="divide-y text-sm">
        {r.lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-4 py-2">
            <span data-lp="co_product">
              {shownName ?? l.name}
              {l.variant ? ` (${l.variant})` : ""} × {bnNum(l.quantity)}
            </span>
            <span className="tabular-nums">{formatBDT(l.total)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
        {subtotal ? (
          <div data-lp="sum_subtotal" className="flex justify-between">
            <dt>{subtotal}</dt>
            <dd>{formatBDT(r.subtotal)}</dd>
          </div>
        ) : null}
        {r.discount ? (
          <div data-lp="sum_discount" className="flex justify-between text-success">
            <dt>{textOf(texts, "sum_discount")}</dt>
            <dd>-{formatBDT(r.discount)}</dd>
          </div>
        ) : null}
        <div data-lp="sum_delivery" className="flex justify-between">
          <dt>{textOf(texts, "sum_delivery", { area: "" })}</dt>
          <dd>{r.delivery ? formatBDT(r.delivery) : `${textOf(texts, "sum_free")} ${formatBDT(0)}`.trim()}</dd>
        </div>
        <div data-lp="sum_total" className="flex justify-between text-base font-bold">
          <dt>{textOf(texts, "sum_total")}</dt>
          <dd>{formatBDT(r.total)}</dd>
        </div>
        {payment ? (
          <div className="flex justify-between text-muted-foreground">
            <dt>পেমেন্ট</dt>
            <dd>{payment}</dd>
          </div>
        ) : null}
      </dl>
    </>
  );
}
