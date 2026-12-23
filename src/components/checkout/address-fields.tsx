"use client";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useState } from "react";
import { dhakaAreas, divisions } from "@/lib/bd-locations";
import { bnPlace } from "@/lib/bd-locations-bn";
import type { DeliveryFees, LandingDeliveryTexts } from "@/lib/checkout/types";
import type { LandingCheckout } from "@/lib/landing/config";
import { areaText, textOf, type LandingTexts } from "@/lib/landing/texts";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

export type AddressValue = { division: string; district: string; area: string; address: string };

const selectClass =
  "flex h-10 w-full rounded-md border border-input bg-background px-3 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive md:text-sm";

/** Dhaka district areas outside the city, charged as "outside Dhaka". */
export const dhakaOuterAreas = new Set(["savar", "keraniganj", "dhamrai", "nawabganj", "dohar"]);
type Scope = "" | "inside" | "outside";

function scopeOf(v: AddressValue): Scope {
  if (!v.district) return "";
  return v.district === "Dhaka" && v.area && !dhakaOuterAreas.has(v.area)
    ? "inside"
    : v.district === "Dhaka" && !v.area
      ? ""
      : "outside";
}

/** The two choices at checkout. The database picks the delivery charge from these values. */
export const simpleValues = {
  inside: { division: "Dhaka", district: "Dhaka", area: "Dhaka city" },
  outside: { division: "Outside Dhaka", district: "Outside Dhaka", area: "Outside Dhaka" },
};
const simpleScope = (v: AddressValue): Scope =>
  v.district === "Dhaka" ? "inside" : v.district === "Outside Dhaka" ? "outside" : "";

/**
 * The full address first, then the delivery area (inside or outside Dhaka city, with each charge), then division, district and area. Nothing is pre-selected, so the shopper always chooses where the
 * parcel goes and no delivery charge is assumed.
 */
export function AddressFields({
  value,
  onChange,
  errors = {},
  idPrefix = "co",
  fees,
  simple = false,
  landing,
  only,
  texts,
  own,
}: {
  value: AddressValue;
  onChange: (next: AddressValue) => void;
  errors?: Partial<Record<keyof AddressValue, string>>;
  idPrefix?: string;
  /** When given, the shopper first picks inside or outside Dhaka, priced from the delivery settings. */
  fees?: DeliveryFees;
  /** Checkout: only the two delivery-area choices and the full address, no division, district or area fields. */
  simple?: boolean;
  /** An order form on a landing page, with that page's delivery texts. */
  landing?: LandingDeliveryTexts;
  /** Draws one half, so an order form can put its fields in its own order. */
  only?: "address" | "area";
  /** The landing page's own wording. A blank label is only read to screen readers. */
  texts?: Pick<LandingCheckout, "address_label" | "address_placeholder" | "area_label">;
  own?: LandingTexts;
}) {
  const [scope, setScope] = useState<Scope>(() => (simple ? simpleScope(value) : scopeOf(value)));
  const division = divisions.find((d) => d.value === value.division);
  const isDhaka = value.district === "Dhaka";
  const inside = fees && scope === "inside";
  const areaOptions = !fees
    ? dhakaAreas
    : dhakaAreas.filter((a) => (scope === "inside" ? !dhakaOuterAreas.has(a.value) : dhakaOuterAreas.has(a.value)));
  const pick = (next: Scope) => {
    setScope(next);
    if (simple && next) return onChange({ ...value, ...simpleValues[next] });
    onChange(
      next === "inside"
        ? { ...value, division: "Dhaka", district: "Dhaka", area: "" }
        : { ...value, division: "", district: "", area: "" },
    );
  };
  const err = (k: keyof AddressValue) =>
    errors[k] ? (
      <p id={`${idPrefix}-${k}-err`} className="mt-1 text-sm text-destructive">
        {errors[k]}
      </p>
    ) : null;
  /** Ties a field to its message, so a screen reader reads both. */
  const invalid = (k: keyof AddressValue) => ({
    "aria-invalid": !!errors[k],
    "aria-describedby": errors[k] ? `${idPrefix}-${k}-err` : undefined,
  });
  const scopeOnly = simple || (fees && !scope);
  const outsideChoice = [
    "outside",
    areaText(own, "outside_dhaka", fees?.outsideName ?? "ঢাকার বাইরে"),
    fees?.outside,
  ] as const;
  const insideChoice = [
    "inside",
    areaText(own, "dhaka_city", fees?.insideName ?? "ঢাকার ভিতরে"),
    fees?.inside,
  ] as const;
  // An area without a charge is one the shop has switched off.
  const choices = (simple && !landing ? [outsideChoice, insideChoice] : [insideChoice, outsideChoice]).filter(
    (c) => c[2] !== null,
  );
  const scopeRadios =
    fees || simple ? (
      <fieldset className="sm:col-span-3">
        <legend
          data-lp="co_label co_label_area"
          className={cn("mb-2 font-semibold", texts?.area_label === "" && "sr-only")}
        >
          {texts?.area_label || "ডেলিভারি এলাকা"}
          <span className="text-destructive">*</span>
        </legend>
        <div className="grid gap-2">
          {choices.map(([k, label, fee], i) => (
            <label
              key={k}
              data-co="choice"
              className="flex cursor-pointer items-center gap-3 rounded-md border border-transparent bg-secondary p-3.5 has-checked:border-primary has-checked:bg-primary/5"
            >
              <input
                // Where the form moves the shopper to when no delivery area is chosen.
                id={scopeOnly && i === 0 ? `${idPrefix}-district` : undefined}
                aria-describedby={errors.district ? `${idPrefix}-district-err` : undefined}
                type="radio"
                name={`${idPrefix}-scope`}
                value={k}
                checked={scope === k}
                onChange={() => pick(k)}
                className="size-4 accent-primary"
                required
              />
              <span data-lp={k === "inside" ? "area_inside" : "area_outside"} className="flex-1 font-bold">
                {label}
              </span>
              {typeof fee === "number" ? (
                <span className="tabular font-bold text-primary">
                  {fee ? formatBDT(fee) : (landing?.freeText ?? textOf(own, "sum_free"))}
                </span>
              ) : null}
            </label>
          ))}
        </div>
        {landing?.note ? (
          <p data-lp="co_delivery_note" className="mt-2 text-sm text-muted-foreground">
            {landing.note}
          </p>
        ) : null}
        {err("district")}
      </fieldset>
    ) : null;
  const addressBox = (
    <div className="sm:col-span-3">
      <Label
        htmlFor={`${idPrefix}-address`}
        data-lp="co_label co_label_address"
        className={cn("text-base font-semibold", texts?.address_label === "" && "sr-only")}
      >
        {texts?.address_label || "আপনার ঠিকানা"}
        <span className="text-destructive">*</span>
      </Label>
      <textarea
        id={`${idPrefix}-address`}
        className="flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-base outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-invalid:border-destructive md:text-sm"
        value={value.address}
        {...invalid("address")}
        placeholder={texts?.address_placeholder ?? "বাড়ি নম্বর, রাস্তা, মহল্লা, কাছাকাছি পরিচিত স্থান"}
        maxLength={300}
        onChange={(e) => onChange({ ...value, address: e.target.value })}
        required
      />
      {err("address")}
    </div>
  );
  if (only === "address") return addressBox;
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      {only ? null : addressBox}
      {scopeRadios}
      {scopeOnly ? null : (
        <>
          <div className={inside ? "hidden" : undefined}>
            <Label htmlFor={`${idPrefix}-division`}>বিভাগ</Label>
            <select
              id={`${idPrefix}-division`}
              className={selectClass}
              value={value.division}
              {...invalid("division")}
              onChange={(e) => onChange({ ...value, division: e.target.value, district: "", area: "" })}
              required
            >
              <option value="">বিভাগ নির্বাচন করুন</option>
              {divisions.map((d) => (
                <option key={d.value} value={d.value}>
                  {bnPlace(d.value, d.label)}
                </option>
              ))}
            </select>
            {err("division")}
          </div>
          <div className={inside ? "hidden" : undefined}>
            <Label htmlFor={`${idPrefix}-district`}>জেলা</Label>
            <select
              id={`${idPrefix}-district`}
              className={selectClass}
              value={value.district}
              disabled={!division}
              {...invalid("district")}
              onChange={(e) => onChange({ ...value, district: e.target.value, area: "" })}
              required
            >
              <option value="">{division ? "জেলা নির্বাচন করুন" : "আগে বিভাগ নির্বাচন করুন"}</option>
              {division?.districts.map((d) => (
                <option key={d.value} value={d.value}>
                  {bnPlace(d.value, d.label)}
                </option>
              ))}
            </select>
            {err("district")}
          </div>
          <div>
            <Label htmlFor={`${idPrefix}-area`}>{isDhaka ? "থানা / এলাকা" : "উপজেলা / এলাকা"}</Label>
            {isDhaka ? (
              <select
                id={`${idPrefix}-area`}
                className={selectClass}
                value={value.area}
                {...invalid("area")}
                onChange={(e) => onChange({ ...value, area: e.target.value })}
                required
              >
                <option value="">এলাকা নির্বাচন করুন</option>
                {areaOptions.map((a) => (
                  <option key={a.value} value={a.value}>
                    {bnPlace(a.value, a.label)}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                id={`${idPrefix}-area`}
                value={value.area}
                disabled={!value.district}
                {...invalid("area")}
                placeholder="যেমন: সদর"
                maxLength={120}
                onChange={(e) => onChange({ ...value, area: e.target.value })}
                required
              />
            )}
            {err("area")}
          </div>
        </>
      )}
    </div>
  );
}
