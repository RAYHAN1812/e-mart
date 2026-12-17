"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import {
  addOrderNote,
  bookShipment,
  changeOrderStatus,
  refreshShipment,
  updateOrderDetails,
  type ActionState,
} from "../actions";

function Result({ state }: { state: ActionState }) {
  if (state.error)
    return (
      <p role="alert" className="text-sm text-destructive">
        {state.error}
      </p>
    );
  if (state.ok)
    return (
      <p role="status" className="text-sm text-success">
        {state.ok}
      </p>
    );
  return null;
}

const verb: Partial<Record<OrderStatus, string>> = {
  confirmed: "Confirm order",
  processing: "Start processing",
  packed: "Mark packed",
  shipped: "Mark shipped",
  out_for_delivery: "Out for delivery",
  delivered: "Mark delivered",
  cancelled: "Cancel order",
  returned: "Mark returned",
  refunded: "Mark refunded",
};

export function StatusActions({
  orderId,
  number,
  next,
}: {
  orderId: string;
  number: string;
  next: readonly OrderStatus[];
}) {
  const [state, action, pending] = useActionState(changeOrderStatus, {});
  const [cancelling, setCancelling] = useState(false);
  if (next.length === 0)
    return <p className="text-sm text-muted-foreground">This order is closed. No further status changes.</p>;
  const forward = next.filter((s) => s !== "cancelled");
  return (
    <div className="space-y-3">
      <form action={action} className="flex flex-wrap gap-2">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="number" value={number} />
        {forward.map((s) => (
          <Button key={s} type="submit" name="to" value={s} size="sm" disabled={pending}>
            {verb[s] ?? orderStatusLabel[s]}
          </Button>
        ))}
        {next.includes("cancelled") && !cancelling ? (
          <Button type="button" size="sm" variant="outline" onClick={() => setCancelling(true)}>
            Cancel order
          </Button>
        ) : null}
      </form>
      {cancelling ? (
        <form action={action} className="grid gap-2 rounded-md border border-destructive/30 p-3">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="number" value={number} />
          <input type="hidden" name="to" value="cancelled" />
          <label className="grid gap-1 text-sm">
            Reason for cancelling
            <input
              name="note"
              required
              minLength={3}
              maxLength={500}
              className="h-9 rounded-md border border-input bg-background px-3"
              placeholder="For example: customer asked to cancel"
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Reserved stock goes back to inventory and any coupon use is released.
          </p>
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="destructive" disabled={pending}>
              Cancel order
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCancelling(false)}>
              Keep order
            </Button>
          </div>
        </form>
      ) : null}
      <Result state={state} />
    </div>
  );
}

export function NoteForm({ orderId, number }: { orderId: string; number: string }) {
  const [state, action, pending] = useActionState(addOrderNote, {});
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state.ok) form.current?.reset();
  }, [state]);
  return (
    <form ref={form} action={action} className="grid gap-2">
      <input type="hidden" name="orderId" value={orderId} />
      <input type="hidden" name="number" value={number} />
      <label className="sr-only" htmlFor="note-body">
        Internal note
      </label>
      <textarea
        id="note-body"
        name="body"
        rows={2}
        maxLength={4000}
        required
        placeholder="Add an internal note. Customers never see these."
        className="rounded-md border border-input bg-background px-3 py-2 text-sm"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          Add note
        </Button>
        <Result state={state} />
      </div>
    </form>
  );
}

export function CourierBooking({
  orderId,
  number,
  couriers,
}: {
  orderId: string;
  number: string;
  couriers: { id: "steadfast" | "pathao"; name: string; ready: boolean }[];
}) {
  const [state, action, pending] = useActionState(bookShipment, {});
  const ready = couriers.filter((c) => c.ready);
  return (
    <div className="space-y-2">
      {ready.length ? (
        <form action={action} className="flex flex-wrap gap-2">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="number" value={number} />
          {ready.map((c) => (
            <Button key={c.id} type="submit" name="courier" value={c.id} size="sm" disabled={pending}>
              {pending ? "Booking…" : `Book with ${c.name}`}
            </Button>
          ))}
        </form>
      ) : (
        <p className="text-muted-foreground">
          Add the Steadfast or Pathao keys to the server environment to book couriers from here.
        </p>
      )}
      <Result state={state} />
    </div>
  );
}

export function RefreshShipment({ shipmentId, number }: { shipmentId: string; number: string }) {
  const [state, action, pending] = useActionState(refreshShipment, {});
  return (
    <form action={action} className="inline-flex items-center gap-2">
      <input type="hidden" name="shipmentId" value={shipmentId} />
      <input type="hidden" name="number" value={number} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Checking…" : "Check status"}
      </Button>
      <Result state={state} />
    </form>
  );
}

export function EditOrder({
  orderId,
  number,
  values,
}: {
  orderId: string;
  number: string;
  values: { customer_name: string; phone: string; email: string; address_line: string; customer_note: string };
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(updateOrderDetails, {});
  const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
  return (
    <section className="rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Edit order details</h2>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Edit"}
        </Button>
      </div>
      {open ? (
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="number" value={number} />
          <label className="block space-y-1">
            <span className="text-muted-foreground">Customer name</span>
            <input name="customer_name" className={field} defaultValue={values.customer_name} required />
          </label>
          <label className="block space-y-1">
            <span className="text-muted-foreground">Mobile number</span>
            <input name="phone" className={field} defaultValue={values.phone} inputMode="numeric" required />
          </label>
          <label className="block space-y-1">
            <span className="text-muted-foreground">Email (optional)</span>
            <input name="email" type="email" className={field} defaultValue={values.email} />
          </label>
          <label className="block space-y-1">
            <span className="text-muted-foreground">Full address</span>
            <textarea
              name="address_line"
              className="min-h-20 w-full rounded-md border border-input bg-background p-3 text-sm"
              defaultValue={values.address_line}
              required
            />
          </label>
          <label className="block space-y-1">
            <span className="text-muted-foreground">Customer note</span>
            <textarea
              name="customer_note"
              className="min-h-16 w-full rounded-md border border-input bg-background p-3 text-sm"
              defaultValue={values.customer_note}
            />
          </label>
          <p className="text-xs text-muted-foreground">
            Items, prices and totals are not changed. The edit is added to the order notes.
          </p>
          <Result state={state} />
          <Button type="submit" size="sm" disabled={pending}>
            {pending ? "Saving…" : "Save changes"}
          </Button>
        </form>
      ) : null}
    </section>
  );
}
