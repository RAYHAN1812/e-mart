"use client";
import { Answer } from "@/components/admin/action-form";
import { useSend } from "@/components/admin/use-send";
import { Button } from "@/components/ui/button";
import { addCustomerNote } from "../actions";

export function CustomerNoteForm({ customerId }: { customerId: string }) {
  const { state, pending, form } = useSend(addCustomerNote, { empty: true });
  return (
    <form {...form} className="grid gap-2 text-sm">
      <input type="hidden" name="customerId" value={customerId} />
      <textarea
        name="body"
        rows={2}
        required
        maxLength={4000}
        aria-label="Note"
        placeholder="Add a note or log a support conversation"
        className="rounded-md border border-input bg-background px-3 py-2"
      />
      <div className="flex items-center gap-2">
        <select
          name="kind"
          aria-label="Type"
          defaultValue="note"
          className="h-8 rounded-md border border-input bg-background px-2"
        >
          <option value="note">Note</option>
          <option value="support">Support conversation</option>
        </select>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          Save
        </Button>
        <Answer state={state} />
      </div>
    </form>
  );
}
