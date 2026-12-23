"use client";
import { Answer } from "@/components/admin/action-form";
import { useSend } from "@/components/admin/use-send";
import { adjustStock } from "./actions";

export function AdjustForm({ variantId }: { variantId: string }) {
  const { state, pending, form } = useSend(adjustStock, { empty: true });
  return (
    <form {...form} className="flex flex-wrap items-center gap-1.5">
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
      <button
        type="submit"
        disabled={pending}
        className="h-8 rounded-md border px-2.5 text-sm hover:bg-secondary disabled:opacity-50"
      >
        Save
      </button>
      <Answer state={state} />
    </form>
  );
}
