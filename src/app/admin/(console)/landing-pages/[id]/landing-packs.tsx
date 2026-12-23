"use client";
import { ArrowDown, ArrowUp, Copy, Plus } from "lucide-react";
import { useState } from "react";
import { CardHead } from "@/components/admin/card-delete";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MAX_PACK_QUANTITY, MAX_PACKS, type LandingConfig, type PricingTier } from "@/lib/landing/config";
import { packProblem, packVariant } from "@/lib/landing/packs";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";
import { areaCls, fieldCls, makeId } from "./form-bits";
import { paisaToTaka, takaToPaisa } from "./landing-offers";
import type { PreviewProduct } from "./live-preview";

type Pricing = LandingConfig["pricing"];

/** An amount in taka. It keeps what was typed; an empty or wrong amount counts as not filled in. */
export function Money({
  label,
  hint,
  value,
  disabled,
  zero = false,
  onChange,
}: {
  label: string;
  hint?: string;
  /** 0 is an amount too: free. */
  zero?: boolean;
  value: number | null;
  disabled: boolean;
  onChange: (paisa: number | null) => void;
}) {
  const [text, setText] = useState(paisaToTaka(value));
  const amount = (t: string) => (zero ? takaToPaisa(t) : takaToPaisa(t) || null);
  const wrong = text.trim() !== "" && amount(text) === null;
  return (
    <label className="grid content-start gap-1 text-xs font-medium">
      {label}
      <Input
        inputMode="decimal"
        value={text}
        disabled={disabled}
        aria-invalid={wrong}
        onChange={(e) => {
          setText(e.target.value);
          onChange(amount(e.target.value));
        }}
      />
      {wrong ? (
        <span className="font-normal text-destructive">Write an amount like 500 or 499.50.</span>
      ) : hint ? (
        <span className="font-normal text-muted-foreground">{hint}</span>
      ) : null}
    </label>
  );
}

/** Packs of one landing page. Everything on them is written by staff; nothing is filled in or linked by itself. */
export function LandingPacksEditor({
  pricing,
  product,
  canWrite,
  allFree,
  onChange,
}: {
  pricing: Pricing;
  /** This page delivers for free everywhere. */
  allFree: boolean;
  product: PreviewProduct | null;
  canWrite: boolean;
  onChange: (patch: Partial<Pricing>) => void;
}) {
  const { tiers } = pricing;
  const set = (list: PricingTier[]) => onChange({ tiers: list });
  const patch = (idx: number, p: Partial<PricingTier>) => set(tiers.map((t, i) => (i === idx ? { ...t, ...p } : t)));
  const move = (idx: number, d: -1 | 1) => {
    const next = [...tiers];
    [next[idx], next[idx + d]] = [next[idx + d]!, next[idx]!];
    set(next);
  };
  const add = () =>
    set([
      ...tiers,
      {
        id: makeId("pack"),
        label: "",
        subtitle: "",
        badge: "",
        variant_id: "",
        quantity: null,
        price: null,
        original_price: null,
        free_delivery_badge: false,
        free_delivery: false,
        is_default: false,
        enabled: true,
      },
    ]);
  const duplicate = (idx: number) =>
    set([
      ...tiers.slice(0, idx + 1),
      { ...tiers[idx]!, id: makeId("pack"), is_default: false },
      ...tiers.slice(idx + 1),
    ]);

  /** The same rule as checkout: this option is free to deliver, or enough pieces of the product are. */
  const deliveryIsFree = (t: PricingTier) => {
    if (allFree || t.free_delivery) return true;
    const v = packVariant(t, product?.variants ?? []);
    const from = v?.free_delivery ? 1 : product?.free_delivery_min_qty;
    return Boolean(from && t.quantity && t.quantity >= from);
  };
  const variants = product?.variants ?? [];
  const full = tiers.length >= MAX_PACKS;

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2" role="group" aria-label="How the product is sold">
        {(
          [
            ["regular", "Single price", "The product’s own price. Shoppers choose the quantity."],
            ["pax", "Packs", "Pack cards you write yourself, with your own quantities and prices."],
          ] as const
        ).map(([mode, title, text]) => (
          <button
            key={mode}
            type="button"
            disabled={!canWrite}
            aria-pressed={pricing.mode === mode}
            onClick={() => onChange({ mode })}
            className={cn(
              "rounded-xl border-2 p-3.5 text-left transition-colors",
              pricing.mode === mode ? "border-primary bg-primary/5" : "border-border hover:border-black/25",
            )}
          >
            <p className="text-sm font-bold">{title}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">{text}</p>
          </button>
        ))}
      </div>

      {pricing.mode === "pax" ? (
        <div className="space-y-3 rounded-lg border bg-secondary/20 p-3.5">
          <Input
            value={pricing.section_title ?? ""}
            onChange={(e) => onChange({ section_title: e.target.value })}
            placeholder="Heading above the packs (empty: not shown)"
            aria-label="Heading above the packs"
            maxLength={120}
            disabled={!canWrite}
          />
          {tiers.length === 0 ? (
            <p className="rounded border border-dashed p-4 text-center text-xs text-muted-foreground">
              No packs. The page sells the product at its single price until you add one.
            </p>
          ) : null}
          {tiers.map((t, idx) => {
            const name = `pack ${idx + 1}`;
            const problem = packProblem({ ...pricing, tiers: [t] }, variants)?.replace(/^Pack 1[^:]*: /, "");
            return (
              <div key={t.id} data-pack={t.id} className="space-y-3 rounded-lg border bg-background p-3">
                <CardHead
                  name={name}
                  question="Delete this pack? Orders already placed keep it."
                  disabled={!canWrite}
                  onDelete={() => set(tiers.filter((x) => x.id !== t.id))}
                >
                  <span>Pack {idx + 1}</span>
                  <label className="inline-flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      className="accent-primary"
                      checked={t.enabled !== false}
                      aria-label={`Show ${name}`}
                      onChange={(e) => patch(idx, { enabled: e.target.checked })}
                      disabled={!canWrite}
                    />
                    Show
                  </label>
                  <span className="flex gap-1">
                    {(
                      [
                        [-1, ArrowUp, "up", idx === 0],
                        [1, ArrowDown, "down", idx === tiers.length - 1],
                      ] as const
                    ).map(([d, Icon, word, end]) => (
                      <Button
                        key={word}
                        type="button"
                        variant="outline"
                        size="icon"
                        className="size-8"
                        aria-label={`Move ${name} ${word}`}
                        disabled={!canWrite || end}
                        onClick={() => move(idx, d)}
                      >
                        <Icon className="size-4" />
                      </Button>
                    ))}
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      className="size-8"
                      aria-label={`Duplicate ${name}`}
                      title="Duplicate"
                      disabled={!canWrite || full}
                      onClick={() => duplicate(idx)}
                    >
                      <Copy className="size-4" />
                    </Button>
                  </span>
                </CardHead>

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <label className="grid content-start gap-1 text-xs font-medium sm:col-span-2">
                    Title
                    <Input
                      value={t.label}
                      maxLength={80}
                      onChange={(e) => patch(idx, { label: e.target.value })}
                      disabled={!canWrite}
                    />
                  </label>
                  <label className="grid content-start gap-1 text-xs font-medium sm:col-span-2">
                    Badge (optional)
                    <Input
                      value={t.badge ?? ""}
                      maxLength={40}
                      placeholder="Best Value, Popular, Special Offer…"
                      onChange={(e) => patch(idx, { badge: e.target.value })}
                      disabled={!canWrite}
                    />
                  </label>
                  <label className="grid content-start gap-1 text-xs font-medium">
                    Quantity (pieces)
                    <Input
                      type="number"
                      min={1}
                      max={MAX_PACK_QUANTITY}
                      value={t.quantity ?? ""}
                      onChange={(e) => {
                        const n = Math.floor(Number(e.target.value));
                        patch(idx, { quantity: n >= 1 ? Math.min(MAX_PACK_QUANTITY, n) : null });
                      }}
                      disabled={!canWrite}
                    />
                  </label>
                  <Money
                    label="Selling price (৳)"
                    hint="For the whole pack"
                    value={t.price}
                    disabled={!canWrite}
                    onChange={(price) => patch(idx, { price })}
                  />
                  <Money
                    label="Original price (৳, optional)"
                    hint="Shown struck through"
                    value={t.original_price}
                    disabled={!canWrite}
                    onChange={(original_price) => patch(idx, { original_price })}
                  />
                  {variants.length > 1 ? (
                    <label className="grid content-start gap-1 text-xs font-medium">
                      Send and count stock from
                      <select
                        className={fieldCls}
                        value={t.variant_id ?? ""}
                        onChange={(e) => patch(idx, { variant_id: e.target.value })}
                        disabled={!canWrite}
                      >
                        <option value="">Default option</option>
                        {variants.map((v) => (
                          <option key={v.id} value={v.id}>
                            {v.title}
                          </option>
                        ))}
                      </select>
                      <span className="font-normal text-muted-foreground">Doesn’t change the price.</span>
                    </label>
                  ) : null}
                  <label className="grid content-start gap-1 text-xs font-medium sm:col-span-2 lg:col-span-4">
                    Description (optional)
                    <textarea
                      className={cn(areaCls, "min-h-14 font-normal")}
                      value={t.subtitle ?? ""}
                      maxLength={300}
                      onChange={(e) => patch(idx, { subtitle: e.target.value })}
                      disabled={!canWrite}
                    />
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs">
                  <label className="flex items-center gap-1.5 font-medium">
                    <input
                      type="radio"
                      name="lp-default-tier"
                      className="accent-primary"
                      aria-label={`Select ${name} first`}
                      checked={Boolean(t.is_default)}
                      onChange={() => set(tiers.map((x, i) => ({ ...x, is_default: i === idx })))}
                      disabled={!canWrite}
                    />
                    Selected when the page opens
                  </label>
                  <label className="flex items-center gap-1.5 font-medium">
                    <input
                      type="checkbox"
                      className="accent-primary"
                      aria-label={`Free delivery for ${name}`}
                      checked={Boolean(t.free_delivery)}
                      onChange={(e) => patch(idx, { free_delivery: e.target.checked })}
                      disabled={!canWrite}
                    />
                    Free delivery
                  </label>
                  <span className="text-muted-foreground">
                    {deliveryIsFree(t)
                      ? "Delivery is free: the page says so"
                      : "Delivery is charged (see Delivery below)"}
                  </span>
                  {t.price && t.quantity && t.quantity > 1 ? (
                    <span className="text-muted-foreground">{formatBDT(Math.floor(t.price / t.quantity))} a piece</span>
                  ) : null}
                </div>
                {product && problem ? (
                  <p className="text-xs text-amber-800" data-pack-problem="">
                    {problem[0]!.toUpperCase() + problem.slice(1)}
                  </p>
                ) : null}
              </div>
            );
          })}
          <Button type="button" variant="outline" size="sm" onClick={add} disabled={!canWrite || full}>
            <Plus className="mr-1 size-3.5" /> Add pack
          </Button>
        </div>
      ) : null}
    </>
  );
}
