"use client";
import { CheckCircle2 } from "lucide-react";
import { useEffect, useRef } from "react";
import type { Receipt } from "@/lib/checkout/types";
import { displayOrderNumber } from "@/lib/order-number";
import { textOf, type LandingTexts } from "@/lib/landing/texts";
import { formatBDT } from "@/lib/money";
import { track } from "@/lib/tracking/data-layer";
import { ReceiptLines } from "./receipt-lines";

export type Placed = { number: string; token: string; total: number; receipt: Receipt | null };

/** Shown in the place of the order form once the order is saved, so the customer stays on the page they ordered from. */
export function OrderSuccess({
  placed,
  texts,
  shownName,
}: {
  placed: Placed;
  /** A landing page's own wording, and its own name for the product. */
  texts?: LandingTexts;
  shownName?: string;
}) {
  const box = useRef<HTMLElement>(null);
  const { receipt } = placed;
  const number = displayOrderNumber(placed.number);
  const heading = textOf(texts, "thanks_heading", { shop: receipt?.heading, number });
  const message = textOf(texts, "thanks_message", { shop: receipt?.message, number });
  const status = textOf(texts, "thanks_status", { shop: receipt?.status, number });
  const numberLine = textOf(texts, "thanks_number", { number });
  const link = textOf(texts, "thanks_link");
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
        {heading ? (
          <h2 data-lp="thanks_heading" className="mt-3 text-xl font-bold sm:text-2xl">
            {heading}
          </h2>
        ) : null}
        {message ? (
          <p data-lp="thanks_message" className="mt-2 whitespace-pre-line text-muted-foreground">
            {message}
          </p>
        ) : null}
        {numberLine ? (
          <p
            data-lp="thanks_number"
            className="mt-3 inline-block rounded-md bg-primary/5 px-4 py-2 font-bold text-primary tabular-nums"
          >
            {numberLine}
          </p>
        ) : null}
        {status ? (
          <p data-lp="thanks_status" className="mt-2 text-sm text-muted-foreground">
            {status}
          </p>
        ) : null}
      </div>
      {receipt ? (
        <ReceiptLines receipt={receipt} texts={texts} shownName={shownName} />
      ) : (
        <p data-lp="sum_total" className="text-center font-bold">
          {textOf(texts, "sum_total")}: {formatBDT(placed.total)}
        </p>
      )}
      {link ? (
        <p className="text-center text-sm">
          <a
            data-lp="thanks_link"
            href={`/order/${encodeURIComponent(placed.number)}?t=${placed.token}`}
            target="_blank"
            className="font-medium text-primary underline underline-offset-4"
          >
            {link}
          </a>
        </p>
      ) : null}
    </section>
  );
}
