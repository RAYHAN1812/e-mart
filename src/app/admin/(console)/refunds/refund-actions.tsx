"use client";
import { ActionForm, field, SubmitButton } from "@/components/admin/action-form";
import { ActionButton } from "@/components/admin/action-button";
import { completeRefund, failRefund, requestRefund } from "./actions";

export function RefundActions({ id }: { id: string }) {
  return (
    <div className="flex flex-wrap items-end gap-3">
      <ActionForm action={completeRefund}>
        {() => (
          <div className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="id" value={id} />
            <label className="grid gap-1 text-xs text-muted-foreground">
              Transaction ID (bKash/Nagad/bank)
              <input name="reference" className={field} />
            </label>
            <SubmitButton>Refund complete</SubmitButton>
          </div>
        )}
      </ActionForm>
      <ActionButton action={failRefund} fields={{ id }} question="Reject this refund?" yes="Reject">
        Rejected
      </ActionButton>
    </div>
  );
}

export function RefundRequestForm({ orderId, max }: { orderId: string; max: number }) {
  return (
    <ActionForm action={requestRefund} resetOnSuccess>
      {() => (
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
          <SubmitButton>Add refund request</SubmitButton>
        </>
      )}
    </ActionForm>
  );
}
