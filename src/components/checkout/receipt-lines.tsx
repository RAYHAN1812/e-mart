import { bnNum } from "@/lib/bn";
import type { Receipt } from "@/lib/checkout/types";
import { formatBDT } from "@/lib/money";

/** The products and amounts of a saved order. */
export function ReceiptLines({ receipt: r, payment }: { receipt: Receipt; payment?: string }) {
  return (
    <>
      <ul className="divide-y text-sm">
        {r.lines.map((l, i) => (
          <li key={i} className="flex justify-between gap-4 py-2">
            <span>
              {l.name}
              {l.variant ? ` (${l.variant})` : ""} × {bnNum(l.quantity)}
            </span>
            <span className="tabular-nums">{formatBDT(l.total)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1 border-t pt-3 text-sm">
        <div className="flex justify-between">
          <dt>পণ্যের মূল্য</dt>
          <dd>{formatBDT(r.subtotal)}</dd>
        </div>
        {r.discount ? (
          <div className="flex justify-between text-success">
            <dt>ছাড়</dt>
            <dd>-{formatBDT(r.discount)}</dd>
          </div>
        ) : null}
        <div className="flex justify-between">
          <dt>ডেলিভারি চার্জ</dt>
          <dd>{r.delivery ? formatBDT(r.delivery) : "ফ্রি"}</dd>
        </div>
        <div className="flex justify-between text-base font-bold">
          <dt>সর্বমোট</dt>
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
