"use client";
import { ActionForm, submitBtn } from "@/components/admin/action-form";
import { cancelPurchaseOrder, receivePurchaseOrder } from "../../actions";

export function PoActions({ id }: { id: string }) {
  return (
    <section className="flex flex-wrap items-start gap-4 rounded-lg border bg-card p-4">
      <ActionForm action={receivePurchaseOrder}>
        {(pending) => (
          <>
            <input type="hidden" name="id" value={id} />
            <p className="text-sm text-muted-foreground">মাল হাতে পেলে চাপুন। সব পণ্যের স্টক এই পরিমাণে বাড়বে।</p>
            <button type="submit" disabled={pending} className={submitBtn}>
              মাল বুঝে নিন
            </button>
          </>
        )}
      </ActionForm>
      <ActionForm action={cancelPurchaseOrder} className="ml-auto">
        {(pending) => (
          <>
            <input type="hidden" name="id" value={id} />
            <button
              type="submit"
              disabled={pending}
              className="inline-flex h-9 items-center rounded-md border px-4 text-sm hover:bg-muted"
            >
              অর্ডার বাতিল করুন
            </button>
          </>
        )}
      </ActionForm>
    </section>
  );
}
