"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { saveCoupon, type CouponState } from "./actions";

export type CouponRow = {
  id: string;
  code: string;
  description: string | null;
  kind: "percent" | "fixed" | "free_shipping";
  value: number;
  max_discount: number | null;
  min_subtotal: number;
  usage_limit: number | null;
  per_customer_limit: number;
  used_count: number;
  starts_at: string | null;
  ends_at: string | null;
  first_order_only: boolean;
  is_active: boolean;
  category_ids: string[];
};
const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
const taka = (p: number | null | undefined) => (p ? String(p / 100) : "");
const local = (iso: string | null) =>
  iso ? new Date(new Date(iso).getTime() + 6 * 3600_000).toISOString().slice(0, 16) : "";

export function CouponForm({ coupon, categories }: { coupon?: CouponRow; categories: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<CouponState, FormData>(saveCoupon, {});
  const [kind, setKind] = useState(coupon?.kind ?? "percent");
  return (
    <form action={action} className="grid gap-3 text-sm sm:grid-cols-4">
      <input type="hidden" name="id" value={coupon?.id ?? ""} />
      <label className="grid gap-1">
        Code
        <input name="code" defaultValue={coupon?.code} className={`${field} uppercase`} required />
      </label>
      <label className="grid gap-1 sm:col-span-3">
        Description (staff only)
        <input name="description" defaultValue={coupon?.description ?? ""} className={field} />
      </label>
      <label className="grid gap-1">
        Type
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={field}>
          <option value="percent">Percent off</option>
          <option value="fixed">Amount off</option>
          <option value="free_shipping">Free delivery</option>
        </select>
      </label>
      {kind === "percent" ? (
        <>
          <label className="grid gap-1">
            Percent off
            <input
              name="percent"
              type="number"
              min={1}
              max={90}
              defaultValue={coupon?.kind === "percent" ? coupon.value : ""}
              className={field}
            />
          </label>
          <label className="grid gap-1">
            Cap (৳, optional)
            <input
              name="max_discount"
              inputMode="decimal"
              defaultValue={taka(coupon?.max_discount)}
              className={field}
            />
          </label>
        </>
      ) : (
        <input type="hidden" name="max_discount" value="" />
      )}
      {kind === "fixed" ? (
        <label className="grid gap-1">
          Amount off (৳)
          <input
            name="amount"
            inputMode="decimal"
            defaultValue={coupon?.kind === "fixed" ? taka(coupon.value) : ""}
            className={field}
          />
        </label>
      ) : (
        <input type="hidden" name="amount" value="" />
      )}
      <label className="grid gap-1">
        Minimum order (৳)
        <input name="min_subtotal" inputMode="decimal" defaultValue={taka(coupon?.min_subtotal)} className={field} />
      </label>
      <label className="grid gap-1">
        Total uses (blank: no limit)
        <input name="usage_limit" type="number" min={1} defaultValue={coupon?.usage_limit ?? ""} className={field} />
      </label>
      <label className="grid gap-1">
        Uses per customer
        <input
          name="per_customer_limit"
          type="number"
          min={1}
          defaultValue={coupon?.per_customer_limit ?? 1}
          className={field}
        />
      </label>
      <label className="grid gap-1">
        Starts (Dhaka time)
        <input
          name="starts_at"
          type="datetime-local"
          defaultValue={local(coupon?.starts_at ?? null)}
          className={field}
        />
      </label>
      <label className="grid gap-1">
        Ends
        <input name="ends_at" type="datetime-local" defaultValue={local(coupon?.ends_at ?? null)} className={field} />
      </label>
      <label className="grid gap-1 sm:col-span-2">
        Only for these categories (none: whole store)
        <select name="category_ids" multiple defaultValue={coupon?.category_ids ?? []} className={`${field} h-24 py-1`}>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col justify-center gap-2 sm:col-span-2">
        <label className="flex items-center gap-2">
          <input type="checkbox" name="first_order_only" defaultChecked={coupon?.first_order_only} /> First order only
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="is_active" defaultChecked={coupon?.is_active ?? true} /> Active
        </label>
      </div>
      <div className="flex items-center gap-3 sm:col-span-4">
        <Button type="submit" size="sm" disabled={pending}>
          {coupon ? "Save coupon" : "Create coupon"}
        </Button>
        {state.error ? (
          <span role="alert" className="text-destructive">
            {state.error}
          </span>
        ) : state.ok ? (
          <span role="status" className="text-success">
            {state.ok}
          </span>
        ) : null}
      </div>
    </form>
  );
}
