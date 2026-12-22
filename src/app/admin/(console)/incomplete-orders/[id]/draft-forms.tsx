"use client";
import Link from "next/link";
import { useActionState, useState, useTransition } from "react";
import type { AddressValue } from "@/components/checkout/address-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { approveHeld, convertDraft, recheckHeld, rejectHeld, updateDraft, type DraftActionState } from "../actions";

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
            View order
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
          <Label htmlFor="d-name">Name</Label>
          <Input id="d-name" name="name" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div>
          <Label htmlFor="d-phone">Phone</Label>
          <Input id="d-phone" name="phone" value={phone} onChange={(e) => setPhone(e.target.value)} required />
        </div>
      </div>
      <p className="text-sm text-muted-foreground">
        Delivery area chosen by the customer:{" "}
        {[address.area, address.district].filter(Boolean).join(", ") || "not chosen"}
      </p>
      <div>
        <Label htmlFor="d-address">Address</Label>
        <Input
          id="d-address"
          value={address.address}
          onChange={(e) => setAddress({ ...address, address: e.target.value })}
          placeholder="House, road, landmark"
        />
      </div>
      <div>
        <Label htmlFor="d-note">Delivery notes</Label>
        <Input id="d-note" name="note" value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending || disabled || !!state.orderNumber}>
          {pending ? "Creating…" : "Create cash on delivery order"}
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
        <Label htmlFor="d-staff-note">Staff note</Label>
        <textarea
          id="d-staff-note"
          name="staffNote"
          defaultValue={staffNote}
          maxLength={1000}
          className="flex min-h-20 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="e.g. Didn't answer, will call again in the afternoon"
        />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="submit" name="intent" value="note" size="sm" variant="outline" disabled={pending}>
          Save note
        </Button>
        {status === "open" ? (
          <Button type="submit" name="intent" value="dismiss" size="sm" variant="ghost" disabled={pending}>
            Reject
          </Button>
        ) : status === "dismissed" ? (
          <Button type="submit" name="intent" value="reopen" size="sm" variant="ghost" disabled={pending}>
            Reopen
          </Button>
        ) : null}
      </div>
      <Result state={state} />
    </form>
  );
}

/** Approve, reject or recheck a checkout that was held by the delivery-history rules. */
export function HeldActions({ id }: { id: string }) {
  const [state, setState] = useState<DraftActionState>({});
  const [pending, start] = useTransition();
  const run = (fn: (id: string) => Promise<DraftActionState>) => start(async () => setState(await fn(id)));
  return (
    <div className="mt-4 space-y-2 border-t pt-3">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" disabled={pending} onClick={() => run(approveHeld)}>
          Approve and create order
        </Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => run(recheckHeld)}>
          Recheck history
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(rejectHeld)}>
          Reject
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Approving creates a normal order at today&apos;s prices and does not book a courier.
      </p>
      <Result state={state} />
    </div>
  );
}
