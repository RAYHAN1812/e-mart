"use client";
import Link from "next/link";
import { useActionState, useState } from "react";
import { AddressFields, type AddressValue } from "@/components/checkout/address-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { convertDraft, updateDraft, type DraftActionState } from "../actions";

function Result({ state }: { state: DraftActionState }) {
  if (state.error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="text-sm text-success">
        {state.ok}{" "}
        {state.orderNumber ? (
          <Link className="underline" href={`/admin/orders/${state.orderNumber}`}>
            অর্ডার দেখুন
          </Link>
        ) : null}
      </p>
    );
  return null;
}

export function ConvertForm({
  id,
  initial,
  disabled,
}: {
  id: string;
  initial: { name: string; phone: string; note: string } & AddressValue;
  disabled: boolean;
}) {
  const [state, action, pending] = useActionState(convertDraft, {});
  const [name, setName] = useState(initial.name);
  const [phone, setPhone] = useState(initial.phone);
  const [note, setNote] = useState(initial.note);
  const [address, setAddress] = useState<AddressValue>(initial);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="division" value={address.division} />
      <input type="hidden" name="district" value={address.district} />
      <input type="hidden" name="area" value={address.area} />
      <input type="hidden" name="address" value={address.address} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="d-name">নাম</Label>
          <Input id="d-name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <Label htmlFor="d-phone">ফোন</Label>
          <Input id="d-phone" name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </div>
      </div>
      <AddressFields value={address} onChange={setAddress} idPrefix="d" />
      <div>
        <Label htmlFor="d-note">ডেলিভারি নির্দেশনা</Label>
        <Input id="d-note" name="note" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending || disabled || !!state.orderNumber}>
          {pending ? "তৈরি হচ্ছে…" : "ক্যাশ অন ডেলিভারি অর্ডার তৈরি করুন"}
        </Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function DraftStatusForm({ id, status, staffNote }: { id: string; status: string; staffNote: string }) {
  const [state, action, pending] = useActionState(updateDraft, {});
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <div>
        <Label htmlFor="d-staff-note">স্টাফ নোট</Label>
        <textarea
          id="d-staff-note"
          name="staffNote"
          defaultValue={staffNote}
          maxLength={1000}
          className="flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="যেমন: কল ধরেননি, বিকেলে আবার কল করব"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="intent" value="note" size="sm" variant="outline" disabled={pending}>
          নোট সংরক্ষণ
        </Button>
        {status === "open" ? (
          <Button type="submit" name="intent" value="dismiss" size="sm" variant="ghost" disabled={pending}>
            বাতিল করুন
          </Button>
        ) : status === "dismissed" ? (
          <Button type="submit" name="intent" value="reopen" size="sm" variant="ghost" disabled={pending}>
            আবার খুলুন
          </Button>
        ) : null}
      </div>
      <Result state={state} />
    </form>
  );
}
