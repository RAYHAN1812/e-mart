"use client";
import { ActionButton } from "@/components/admin/action-button";
import { cancelPurchaseOrder, receivePurchaseOrder } from "../../actions";

export function PoActions({ id }: { id: string }) {
  return (
    <section className="flex flex-wrap items-start gap-4 rounded-lg border bg-card p-4">
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">
          Press when the goods arrive. Stock for every product goes up by these quantities.
        </p>
        <ActionButton
          action={receivePurchaseOrder}
          fields={{ id }}
          question="Have all these goods arrived? The stock goes up now."
          yes="Yes, add to stock"
          variant="default"
        >
          Receive goods
        </ActionButton>
      </div>
      <ActionButton
        action={cancelPurchaseOrder}
        fields={{ id }}
        question="Cancel this purchase order?"
        yes="Yes, cancel it"
        no="Keep it"
        className="ml-auto"
      >
        Cancel order
      </ActionButton>
    </section>
  );
}
