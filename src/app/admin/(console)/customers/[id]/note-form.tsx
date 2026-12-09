"use client";
import { useActionState, useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { addCustomerNote, type NoteState } from "../actions";

export function CustomerNoteForm({ customerId }: { customerId: string }) {
  const [state, action, pending] = useActionState<NoteState, FormData>(addCustomerNote, {});
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) ref.current?.reset();
  }, [state]);
  return (
    <form ref={ref} action={action} className="grid gap-2 text-sm">
      <input type="hidden" name="customerId" value={customerId} />
      <textarea
        name="body"
        rows={2}
        required
        maxLength={4000}
        aria-label="নোট"
        placeholder="নোট লিখুন বা গ্রাহকের সাথে কথোপকথন লিখে রাখুন"
        className="rounded-md border border-input bg-background px-3 py-2"
      />
      <div className="flex items-center gap-2">
        <select
          name="kind"
          aria-label="ধরন"
          defaultValue="note"
          className="h-8 rounded-md border border-input bg-background px-2"
        >
          <option value="note">নোট</option>
          <option value="support">সাপোর্ট কথোপকথন</option>
        </select>
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          সংরক্ষণ
        </Button>
        {state.error ? (
          <span role="alert" className="text-destructive">
            {state.error}
          </span>
        ) : null}
      </div>
    </form>
  );
}
