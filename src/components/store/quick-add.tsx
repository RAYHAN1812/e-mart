"use client";
import Link from "next/link";
import { useState } from "react";
import { ShoppingBag, X } from "lucide-react";
import { useInlineCheckout } from "@/components/checkout/use-inline-checkout";
import { useUiText } from "@/components/ui-settings-provider";
import { langOf } from "@/lib/bn";
import { cn } from "@/lib/utils";
import { Modal } from "./modal";

const base =
  "t-btn relative z-10 flex min-h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-2 text-[13px] leading-tight font-semibold whitespace-nowrap text-accent-foreground transition-[background-color,transform] duration-150 hover:bg-accent/90 active:scale-[0.98] sm:text-sm";

/**
 * The card's one order button. A product without options opens the order form over this page; a product
 * with options opens its own page, where the shopper picks size or colour and orders.
 */
export function QuickAdd({
  productId,
  variantId,
  slug,
  name,
  hasOptions,
  soldOut,
  style,
  text,
}: {
  productId: string;
  variantId?: string;
  slug: string;
  name: string;
  hasOptions: boolean;
  soldOut: boolean;
  /** Owner-set button look (Settings → Product Card & Grid). */
  style?: React.CSSProperties;
  /** Own words of that look, instead of the shop's order button text. */
  text?: string;
}) {
  const shop = useUiText();
  const orderLabel = text || shop.orderLabel;
  const { Form, load } = useInlineCheckout();
  const [open, setOpen] = useState(false);
  // An open form stays: ordering the last piece makes the card sold out while the shopper reads the confirmation.
  if (soldOut && !open) return null;
  const label = `${orderLabel}: ${name}`;
  const content = (
    <>
      <ShoppingBag className="hidden size-4 shrink-0 sm:block" aria-hidden="true" />
      <span className="truncate">{orderLabel}</span>
    </>
  );
  if (!variantId || (hasOptions && !open))
    return (
      <Link href={`/product/${slug}`} lang={langOf(orderLabel)} aria-label={label} className={base} style={style}>
        {content}
      </Link>
    );
  return (
    <>
      <button
        type="button"
        lang={langOf(orderLabel)}
        aria-label={label}
        aria-haspopup="dialog"
        className={cn(base, soldOut && "hidden")}
        style={style}
        onClick={() => {
          load({ variantId, productId });
          setOpen(true);
        }}
      >
        {content}
      </button>
      <Modal
        open={open}
        onClose={() => setOpen(false)}
        label="চেকআউট"
        className="inset-x-0 bottom-0 max-h-[94dvh] overflow-y-auto rounded-t-2xl bg-background p-4 sm:inset-y-6 sm:mx-auto sm:max-w-xl sm:rounded-2xl sm:p-6"
      >
        <div lang="bn" className="mb-3 flex items-center justify-between font-sans">
          <h2 className="text-2xl font-bold">চেকআউট</h2>
          <button
            type="button"
            aria-label="বন্ধ করুন"
            className="-mr-2 grid size-11 place-items-center rounded-md hover:bg-secondary"
            onClick={() => setOpen(false)}
          >
            <X className="size-5" aria-hidden="true" />
          </button>
        </div>
        {Form ? (
          <Form variantId={variantId} idPrefix="qo" summaryPosition="inline" />
        ) : (
          <div className="h-[32rem] animate-pulse rounded-lg bg-secondary" aria-busy="true" />
        )}
      </Modal>
    </>
  );
}
