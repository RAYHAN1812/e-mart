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
            <p className="text-sm text-muted-foreground">
              Press when the goods arrive. Stock for every product goes up by these quantities.
            </p>
            <button type="submit" disabled={pending} className={submitBtn}>
              Receive goods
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
              Cancel order
            </button>
          </>
        )}
      </ActionForm>
    </section>
  );
}
