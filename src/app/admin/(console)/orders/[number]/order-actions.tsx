"use client";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import {
  addOrderNote,
  bookShipment,
  changeOrderStatus,
  deleteOrderComment,
  editOrderComment,
  refreshShipment,
  saveOrderEdit,
  testSteadfastConnection,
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

type EditLine = {
  id: string;
  name: string;
  variant_id: string;
  quantity: number;
  unit_price: number;
  variants: { id: string; title: string }[];
};

const toTaka = (paisa: number) => String(paisa / 100);
const money = (paisa: number) => `৳${(paisa / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

export function EditOrder({
  orderId,
  number,
  values,
  lines: initial,
  deliveryFee,
  discount,
  taxAdded,
}: {
  orderId: string;
  number: string;
  values: { customer_name: string; phone: string; email: string; address_line: string; customer_note: string };
  lines: EditLine[];
  deliveryFee: number;
  discount: number;
  taxAdded: number;
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await saveOrderEdit(prev, fd);
    if (res.ok) setConfirming(false);
    return res;
  }, {});
  const [lines, setLines] = useState(() =>
    initial.map((l) => ({ ...l, price: toTaka(l.unit_price), qty: String(l.quantity) })),
  );
  const [fee, setFee] = useState(toTaka(deliveryFee));
  const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
  const paisa = (v: string) => Math.max(0, Math.round((Number(v) || 0) * 100));
  const qtyOf = (v: string) => Math.max(1, Math.floor(Number(v) || 1));
  const subtotal = lines.reduce((n, l) => n + paisa(l.price) * qtyOf(l.qty), 0);
  const disc = Math.min(discount, subtotal);
  const total = subtotal - disc + paisa(fee) + taxAdded;
  const setLine = (i: number, patch: Partial<(typeof lines)[number]>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <section className="rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Edit order</h2>
        <Button type="button" size="sm" variant="outline" onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Edit"}
        </Button>
      </div>
      {open ? (
        <form action={action} className="mt-3 space-y-3">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="number" value={number} />
          <input
            type="hidden"
            name="lines"
            value={JSON.stringify(
              lines.map((l) => ({
                id: l.id,
                variant_id: l.variant_id,
                quantity: qtyOf(l.qty),
                unit_price: paisa(l.price),
              })),
            )}
          />
          <input type="hidden" name="delivery_fee" value={String(paisa(fee) / 100)} />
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
          <div className="space-y-3 border-t pt-3">
            <p className="font-medium">Products</p>
            {lines.map((l, i) => (
              <div key={l.id} className="space-y-2 rounded-md border p-3">
                <p className="font-medium">{l.name}</p>
                {l.variants.length > 1 ? (
                  <label className="block space-y-1">
                    <span className="text-muted-foreground">Package / variant</span>
                    <select
                      className={field}
                      value={l.variant_id}
                      onChange={(e) => setLine(i, { variant_id: e.target.value })}
                    >
                      {l.variants.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.title}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <div className="grid grid-cols-2 gap-2">
                  <label className="block space-y-1">
                    <span className="text-muted-foreground">Quantity</span>
                    <input
                      className={field}
                      inputMode="numeric"
                      value={l.qty}
                      onChange={(e) => setLine(i, { qty: e.target.value })}
                      aria-label={`Quantity of ${l.name}`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-muted-foreground">Unit price (৳)</span>
                    <input
                      className={field}
                      inputMode="decimal"
                      value={l.price}
                      onChange={(e) => setLine(i, { price: e.target.value })}
                      aria-label={`Unit price of ${l.name}`}
                    />
                  </label>
                </div>
                <p className="text-right text-muted-foreground">Line total {money(paisa(l.price) * qtyOf(l.qty))}</p>
              </div>
            ))}
            <label className="block space-y-1">
              <span className="text-muted-foreground">Delivery charge (৳)</span>
              <input
                className={field}
                inputMode="decimal"
                value={fee}
                onChange={(e) => setFee(e.target.value)}
                aria-label="Delivery charge"
              />
            </label>
            <dl className="space-y-1 rounded-md bg-secondary p-3">
              <div className="flex justify-between">
                <dt>Subtotal</dt>
                <dd className="tabular-nums">{money(subtotal)}</dd>
              </div>
              {disc > 0 ? (
                <div className="flex justify-between">
                  <dt>Discount</dt>
                  <dd className="tabular-nums">-{money(disc)}</dd>
                </div>
              ) : null}
              <div className="flex justify-between">
                <dt>Delivery</dt>
                <dd className="tabular-nums">{money(paisa(fee))}</dd>
              </div>
              <div className="flex justify-between border-t pt-1 font-semibold">
                <dt>New total</dt>
                <dd className="tabular-nums">{money(total)}</dd>
              </div>
            </dl>
          </div>
          <p className="text-xs text-muted-foreground">
            The old values are kept in the order&apos;s comments as edit history. Stock held for the order moves with
            the quantities while it is before shipping. Use the status buttons above to change the status.
          </p>
          <Result state={state} />
          {confirming ? (
            <div className="space-y-2 rounded-md border border-warning bg-warning/10 p-3">
              <p>
                Save these changes to order {number}? The new total will be {money(total)}.
              </p>
              <div className="flex gap-2">
                <Button type="submit" size="sm" disabled={pending}>
                  {pending ? "Saving…" : "Confirm and save"}
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setConfirming(false)}>
                  Keep editing
                </Button>
              </div>
            </div>
          ) : (
            <Button type="button" size="sm" onClick={() => setConfirming(true)}>
              Save changes
            </Button>
          )}
        </form>
      ) : null}
    </section>
  );
}

export type Comment = { id: string; body: string; created_at: string; author: string; mine: boolean; system: boolean };

export function OrderComments({
  number,
  comments,
  when,
}: {
  number: string;
  comments: Comment[];
  when: Record<string, string>;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [editState, editAction, editPending] = useActionState(async (prev: ActionState, fd: FormData) => {
    const res = await editOrderComment(prev, fd);
    if (res.ok) setEditing(null);
    return res;
  }, {});
  const [delState, delAction] = useActionState(deleteOrderComment, {});
  return (
    <>
      {comments.length ? (
        <ul className="mt-4 space-y-3 text-sm">
          {comments.map((n) => (
            <li key={n.id} className={n.system ? "rounded-md border bg-card p-3" : "rounded-md bg-secondary p-3"}>
              {editing === n.id ? (
                <form action={editAction} className="grid gap-2">
                  <input type="hidden" name="id" value={n.id} />
                  <input type="hidden" name="number" value={number} />
                  <textarea
                    name="body"
                    rows={3}
                    maxLength={4000}
                    required
                    defaultValue={n.body}
                    aria-label="Edit comment"
                    className="rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                  <div className="flex items-center gap-2">
                    <Button type="submit" size="sm" disabled={editPending}>
                      Save comment
                    </Button>
                    <Button type="button" size="sm" variant="outline" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                    <Result state={editState} />
                  </div>
                </form>
              ) : (
                <>
                  <p className="whitespace-pre-line">{n.body}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span>
                      {n.author} · {when[n.id]}
                    </span>
                    {n.mine && !n.system ? (
                      <>
                        <button type="button" className="text-primary hover:underline" onClick={() => setEditing(n.id)}>
                          Edit
                        </button>
                        <form
                          action={delAction}
                          onSubmit={(e) => {
                            if (!window.confirm("Delete this comment?")) e.preventDefault();
                          }}
                        >
                          <input type="hidden" name="id" value={n.id} />
                          <input type="hidden" name="number" value={number} />
                          <button type="submit" className="text-destructive hover:underline">
                            Delete
                          </button>
                        </form>
                      </>
                    ) : null}
                  </p>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
      <Result state={delState} />
    </>
  );
}

export function SteadfastCheck() {
  const [state, setState] = useState<ActionState>({});
  const [pending, start] = useTransition();
  return (
    <div className="mt-3 space-y-1.5 text-sm">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={pending}
        onClick={() => start(async () => setState(await testSteadfastConnection()))}
      >
        {pending ? "Checking…" : "Check Steadfast keys (no booking)"}
      </Button>
      <Result state={state} />
    </div>
  );
}
