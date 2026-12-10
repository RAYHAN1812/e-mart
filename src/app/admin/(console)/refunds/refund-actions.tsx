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
              Transaction ID (bKash/Nagad/bank)
              <input name="reference" className={field} />
            </label>
            <button type="submit" disabled={pending} className={submitBtn}>
              Refund complete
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
              Rejected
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
            Amount (৳)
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
            Reason
            <input name="reason" required placeholder="e.g. Broken product returned" className={field} />
          </label>
          <button type="submit" disabled={pending} className={submitBtn}>
            Add refund request
          </button>
        </>
      )}
    </ActionForm>
  );
}
