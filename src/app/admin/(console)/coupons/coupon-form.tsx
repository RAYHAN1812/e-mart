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
        কোড
        <input name="code" defaultValue={coupon?.code} className={`${field} uppercase`} required />
      </label>
      <label className="grid gap-1 sm:col-span-3">
        বিবরণ (শুধু স্টাফ দেখবে)
        <input name="description" defaultValue={coupon?.description ?? ""} className={field} />
      </label>
      <label className="grid gap-1">
        ধরন
        <select name="kind" value={kind} onChange={(e) => setKind(e.target.value as typeof kind)} className={field}>
          <option value="percent">শতাংশ ছাড়</option>
          <option value="fixed">নির্দিষ্ট টাকা ছাড়</option>
          <option value="free_shipping">ফ্রি ডেলিভারি</option>
        </select>
      </label>
      {kind === "percent" ? (
        <>
          <label className="grid gap-1">
            শতাংশ ছাড়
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
            সর্বোচ্চ ছাড় (৳, ঐচ্ছিক)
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
          ছাড়ের পরিমাণ (৳)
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
        সর্বনিম্ন অর্ডার (৳)
        <input name="min_subtotal" inputMode="decimal" defaultValue={taka(coupon?.min_subtotal)} className={field} />
      </label>
      <label className="grid gap-1">
        মোট ব্যবহার (খালি: সীমাহীন)
        <input name="usage_limit" type="number" min={1} defaultValue={coupon?.usage_limit ?? ""} className={field} />
      </label>
      <label className="grid gap-1">
        প্রতি গ্রাহকের ব্যবহার
        <input
          name="per_customer_limit"
          type="number"
          min={1}
          defaultValue={coupon?.per_customer_limit ?? 1}
          className={field}
        />
      </label>
      <label className="grid gap-1">
        শুরু (ঢাকার সময়)
        <input
          name="starts_at"
          type="datetime-local"
          defaultValue={local(coupon?.starts_at ?? null)}
          className={field}
        />
      </label>
      <label className="grid gap-1">
        শেষ
        <input name="ends_at" type="datetime-local" defaultValue={local(coupon?.ends_at ?? null)} className={field} />
      </label>
      <label className="grid gap-1 sm:col-span-2">
        শুধু এই ক্যাটাগরিগুলোতে (কিছু না বাছলে পুরো দোকানে)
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
          <input type="checkbox" name="first_order_only" defaultChecked={coupon?.first_order_only} /> শুধু প্রথম অর্ডারে
        </label>
        <label className="flex items-center gap-2">
          <input type="checkbox" name="is_active" defaultChecked={coupon?.is_active ?? true} /> চালু
        </label>
      </div>
      <div className="flex items-center gap-3 sm:col-span-4">
        <Button type="submit" size="sm" disabled={pending}>
          {coupon ? "কুপন সংরক্ষণ" : "কুপন তৈরি করুন"}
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
