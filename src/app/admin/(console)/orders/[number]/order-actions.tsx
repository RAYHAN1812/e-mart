"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ActionButton } from "@/components/admin/action-button";
import { Answer } from "@/components/admin/action-form";
import { useSend } from "@/components/admin/use-send";
import { Button } from "@/components/ui/button";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import { showToast } from "@/lib/stores/toast";
import { tryAction } from "@/lib/try-action";
import {
  addOrderNote,
  bookShipment,
  changeOrderStatus,
  deleteOrder,
  deleteOrderComment,
  editOrderComment,
  refreshShipment,
  saveOrderEdit,
} from "../actions";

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
  const [cancelling, setCancelling] = useState(false);
  const { state, pending, form } = useSend(changeOrderStatus, { onOk: () => setCancelling(false) });
  if (next.length === 0)
    return (
      <div className="space-y-3">
        <p className="text-sm text-muted-foreground">This order is closed. No further status changes.</p>
        <DeleteOrder orderId={orderId} number={number} />
      </div>
    );
  const forward = next.filter((s) => s !== "cancelled");
  return (
    <div className="space-y-3">
      <form {...form} className="flex flex-wrap gap-2">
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
        <DeleteOrder orderId={orderId} number={number} />
      </form>
      {cancelling ? (
        <form {...form} className="grid gap-2 rounded-md border border-destructive/30 p-3">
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
      <Answer state={state} />
    </div>
  );
}

/** Removes the order for good. The question opens below the buttons, so it can't cover anything on a phone. */
function DeleteOrder({ orderId, number }: { orderId: string; number: string }) {
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  if (!asking)
    return (
      <Button type="button" size="sm" variant="destructive" onClick={() => setAsking(true)}>
        Delete permanently
      </Button>
    );
  const close = () => {
    setAsking(false);
    setError("");
  };
  return (
    <div
      role="alertdialog"
      aria-label={`Delete order ${number} permanently`}
      onKeyDown={(e) => e.key === "Escape" && !pending && close()}
      className="grid basis-full gap-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm"
    >
      <p>
        Delete order <strong>{number}</strong> permanently? The order, its products, notes, history, payments and
        courier records are removed for good, and it leaves the reports. This can&apos;t be undone.
      </p>
      <p className="text-xs text-muted-foreground">
        To keep a record, cancel the order instead. An order with a live courier parcel can&apos;t be deleted.
      </p>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          size="sm"
          variant="destructive"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const answer: { ok?: string; error?: string } = await tryAction(deleteOrder(orderId));
              if (!answer.ok) return setError(answer.error ?? "");
              showToast({ title: answer.ok }, 5000);
              router.replace("/admin/orders");
            })
          }
        >
          {pending ? "Deleting…" : "Yes, delete permanently"}
        </Button>
        <Button type="button" size="sm" variant="outline" autoFocus disabled={pending} onClick={close}>
          Keep order
        </Button>
      </div>
    </div>
  );
}

export function NoteForm({ orderId, number }: { orderId: string; number: string }) {
  const { state, pending, form } = useSend(addOrderNote, { empty: true });
  return (
    <form {...form} className="grid gap-2">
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
        <Answer state={state} />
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
  couriers: { id: "steadfast" | "pathao"; name: string; ready: boolean; missing?: string[] }[];
}) {
  // The booked parcel takes the place of these buttons, so the answer is shown in the corner.
  const { state, pending, form } = useSend(bookShipment, {
    onOk: (answer) => showToast({ title: answer.ok! }, 8000),
  });
  return (
    <div className="space-y-3">
      <form {...form} className="grid gap-2 sm:grid-cols-2">
        <input type="hidden" name="orderId" value={orderId} />
        <input type="hidden" name="number" value={number} />
        {couriers.map((c) => (
          <div key={c.id} className="space-y-1">
            <Button
              type="submit"
              name="courier"
              value={c.id}
              size="sm"
              className="w-full"
              variant={c.id === "steadfast" ? "default" : "outline"}
              disabled={pending || !c.ready}
            >
              {pending ? "Booking…" : `Book with ${c.name}`}
            </Button>
            {c.ready ? null : (
              <p className="text-xs text-muted-foreground">
                {c.name} isn&apos;t set up on the server yet
                {c.missing?.length ? `: add ${c.missing.join(", ")}.` : "."}
              </p>
            )}
          </div>
        ))}
      </form>
      <p className="text-xs text-muted-foreground">
        One courier per order. If a booking fails you can retry; a booked parcel can&apos;t be booked again.
      </p>
      <Answer state={state} />
    </div>
  );
}

export function RefreshShipment({ shipmentId, number }: { shipmentId: string; number: string }) {
  const { state, pending, form } = useSend(refreshShipment);
  return (
    <form {...form} className="inline-flex items-center gap-2">
      <input type="hidden" name="shipmentId" value={shipmentId} />
      <input type="hidden" name="number" value={number} />
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Checking…" : "Check status"}
      </Button>
      <Answer state={state} />
    </form>
  );
}

type EditLine = {
  id: string;
  name: string;
  variant_id: string;
  quantity: number;
  unit_price: number;
  line_total: number;
  variants: { id: string; title: string }[];
};

const toTaka = (paisa: number) => String(paisa / 100);
const money = (paisa: number) => `৳${(paisa / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

type EditProps = {
  orderId: string;
  number: string;
  values: { customer_name: string; phone: string; email: string; address_line: string; customer_note: string };
  lines: EditLine[];
  deliveryFee: number;
  discount: number;
  taxAdded: number;
};

export function EditOrder(props: EditProps) {
  const [open, setOpen] = useState(false);
  return (
    <section className="rounded-lg border bg-card p-4 text-sm">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-medium">Edit order</h2>
        <Button type="button" size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
          {open ? "Close" : "Edit"}
        </Button>
      </div>
      {open ? <EditForm {...props} /> : null}
    </section>
  );
}

/** Its own component, so every opening starts from what the order now is. */
function EditForm({ orderId, number, values, lines: initial, deliveryFee, discount, taxAdded }: EditProps) {
  const [confirming, setConfirming] = useState(false);
  const { state, pending, form } = useSend(saveOrderEdit, { onOk: () => setConfirming(false) });
  const [lines, setLines] = useState(() =>
    initial.map((l) => ({ ...l, price: toTaka(l.unit_price), qty: String(l.quantity) })),
  );
  const [fee, setFee] = useState(toTaka(deliveryFee));
  const field = "h-9 w-full rounded-md border border-input bg-background px-3 text-sm";
  const paisa = (v: string) => Math.max(0, Math.round((Number(v) || 0) * 100));
  const qtyOf = (v: string) => Math.max(1, Math.floor(Number(v) || 1));
  const subtotal = lines.reduce(
    (n, l) =>
      n +
      (paisa(l.price) === l.unit_price && qtyOf(l.qty) === l.quantity ? l.line_total : paisa(l.price) * qtyOf(l.qty)),
    0,
  );
  const disc = Math.min(discount, subtotal);
  const total = subtotal - disc + paisa(fee) + taxAdded;
  const setLine = (i: number, patch: Partial<(typeof lines)[number]>) =>
    setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <form {...form} className="mt-3 space-y-3">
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
        The old values are kept in the order&apos;s comments as edit history. Stock held for the order moves with the
        quantities while it is before shipping. Use the status buttons above to change the status.
      </p>
      <Answer state={state} />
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
  const { state: editState, pending: editPending, form } = useSend(editOrderComment, { onOk: () => setEditing(null) });
  return (
    <>
      {comments.length ? (
        <ul className="mt-4 space-y-3 text-sm">
          {comments.map((n) => (
            <li key={n.id} className={n.system ? "rounded-md border bg-card p-3" : "rounded-md bg-secondary p-3"}>
              {editing === n.id ? (
                <form {...form} className="grid gap-2">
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
                    <Answer state={editState} />
                  </div>
                </form>
              ) : (
                <>
                  <p className="whitespace-pre-line">{n.body}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                    <span>
                      {n.author} · {when[n.id]}
                    </span>
                    {n.mine && !n.system ? (
                      <>
                        <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(n.id)}>
                          Edit
                        </Button>
                        <ActionButton
                          action={deleteOrderComment}
                          fields={{ id: n.id, number }}
                          question="Delete this comment?"
                          yes="Delete"
                          variant="ghost"
                          className="text-destructive"
                        >
                          Delete
                        </ActionButton>
                      </>
                    ) : null}
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </>
  );
}
