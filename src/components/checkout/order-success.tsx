"use client";
import { CheckCircle2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Receipt } from "@/lib/checkout/types";
import { displayOrderNumber } from "@/lib/order-number";
import { formatBDT } from "@/lib/money";
import { track } from "@/lib/tracking/data-layer";
import { ReceiptLines } from "./receipt-lines";

export type Placed = { number: string; token: string; total: number; receipt: Receipt | null };

/** Shown in the place of the order form once the order is saved, so the customer stays on the page they ordered from. */
export function OrderSuccess({ placed }: { placed: Placed }) {
  const box = useRef<HTMLElement>(null);
  const { receipt } = placed;
  useEffect(() => {
    // The form was taller than this message, so without this the customer could be looking at something below it.
    box.current?.scrollIntoView({ block: "center" });
    box.current?.focus({ preventScroll: true });
    const p = receipt?.purchase;
    // The same key as the confirmation page uses, so opening that page later never counts the order twice.
    if (p)
      track("purchase", p.items, {
        transaction_id: p.transactionId,
        value: p.value,
        shipping: p.shipping,
        persist: true,
        token: placed.token,
      });
  }, [receipt, placed.token]);
  return (
    <section
      ref={box}
      lang="bn"
      tabIndex={-1}
      role="status"
      data-order-success
      className="space-y-4 rounded-lg border bg-card p-5 font-sans text-foreground outline-none sm:p-6"
    >
      <div className="text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden />
        {receipt?.heading ? <h2 className="mt-3 text-xl font-bold sm:text-2xl">{receipt.heading}</h2> : null}
        {receipt?.message ? <p className="mt-2 text-muted-foreground">{receipt.message}</p> : null}
        <p className="mt-3 inline-block rounded-md bg-primary/5 px-4 py-2 font-bold text-primary">
          অর্ডার নম্বর: <span className="tabular-nums">{displayOrderNumber(placed.number)}</span>
        </p>
        {receipt?.status ? <p className="mt-2 text-sm text-muted-foreground">{receipt.status}</p> : null}
      </div>
      {receipt ? (
        <ReceiptLines receipt={receipt} />
      ) : (
        <p className="text-center font-bold">সর্বমোট: {formatBDT(placed.total)}</p>
      )}
      <p className="text-center text-sm">
        <a
          href={`/order/${encodeURIComponent(placed.number)}?t=${placed.token}`}
          target="_blank"
          className="font-medium text-primary underline underline-offset-4"
        >
          অর্ডারের বিবরণ দেখুন
        </a>
      </p>
    </section>
  );
}
