"use client";
import { ActionForm, field, submitBtn } from "@/components/admin/action-form";
import { completeRefund, failRefund, requestRefund } from "./actions";

export function RefundActions({ id }: { id: string }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <ActionForm action={completeRefund}>
        {(pending) => (
          <div className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={id} />
            <label className="grid gap-1 text-xs text-muted-foreground">
              লেনদেন নম্বর (bKash/Nagad/ব্যাংক)
              <input name="reference" className={field} />
            </label>
            <button type="submit" disabled={pending} className={submitBtn}>
              ফেরত সম্পন্ন
            </button>
          </div>
        )}
      </ActionForm>
      <ActionForm action={failRefund}>
        {(pending) => (
          <>
            <input type="hidden" name="id" value={id} />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-9 items-center rounded-md border px-3 text-sm hover:bg-muted"
            >
              বাতিল
            </button>
          </>
        )}
      </ActionForm>
    </div>
  );
}

export function RefundRequestForm({ orderId, max }: { orderId: string; max: number }) {
  return (
    <ActionForm action={requestRefund} resetOnSuccess>
      {(pending) => (
        <>
          <input type="hidden" name="order_id" value={orderId} />
          <label className="grid gap-1 text-xs text-muted-foreground">
            টাকার পরিমাণ (৳)
            <input
              name="amount"
              type="number"
              min="1"
              step="1"
              max={Math.floor(max / 100)}
              required
              className={field}
            />
          </label>
          <label className="grid gap-1 text-xs text-muted-foreground">
            কারণ
            <input name="reason" required placeholder="যেমন: ভাঙা পণ্য ফেরত এসেছে" className={field} />
          </label>
          <button type="submit" disabled={pending} className={submitBtn}>
            ফেরতের অনুরোধ যোগ করুন
          </button>
        </>
      )}
    </ActionForm>
  );
}
