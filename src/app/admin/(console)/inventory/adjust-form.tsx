"use client";
import { useActionState } from "react";
import { adjustStock, type AdjustState } from "./actions";

export function AdjustForm({ variantId }: { variantId: string }) {
  const [state, action, pending] = useActionState<AdjustState, FormData>(adjustStock, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-1.5">
      <input type="hidden" name="variantId" value={variantId} />
      <input
        name="change"
        inputMode="numeric"
        placeholder="+10 or -2"
        aria-label="Change"
        className="h-8 w-20 rounded-md border border-input bg-background px-2 text-sm"
        required
      />
      <select
        name="reason"
        aria-label="Reason"
        className="h-8 rounded-md border border-input bg-background px-1.5 text-sm"
        defaultValue="purchase"
      >
        <option value="purchase">Received</option>
        <option value="adjustment">Count correction</option>
        <option value="damage">Damaged</option>
        <option value="return_restock">Customer return</option>
      </select>
      <input
        name="note"
        placeholder="Note"
        aria-label="Note"
        maxLength={300}
        className="h-8 w-28 rounded-md border border-input bg-background px-2 text-sm"
      />
      <button type="submit" disabled={pending} className="h-8 rounded-md border px-2.5 text-sm hover:bg-secondary">
        Save
      </button>
      {state.error ? (
        <span role="alert" className="text-xs text-destructive">
          {state.error}
        </span>
      ) : state.ok ? (
        <span role="status" className="text-xs text-success">
          {state.ok}
        </span>
      ) : null}
    </form>
  );
}
