"use client";
import { useActionState, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import { addOrderNote, bookShipment, changeOrderStatus, refreshShipment, type ActionState } from "../actions";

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
  confirmed: "অর্ডার কনফার্ম করুন",
  processing: "প্রসেসিং শুরু করুন",
  packed: "প্যাক হয়েছে চিহ্নিত করুন",
  shipped: "পাঠানো হয়েছে চিহ্নিত করুন",
  out_for_delivery: "ডেলিভারির পথে",
  delivered: "ডেলিভারি হয়েছে চিহ্নিত করুন",
  cancelled: "অর্ডার বাতিল করুন",
  returned: "ফেরত এসেছে চিহ্নিত করুন",
  refunded: "রিফান্ড হয়েছে চিহ্নিত করুন",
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
  if (next.length === 0) return <p className="text-sm text-muted-foreground">এই অর্ডার বন্ধ। অবস্থা আর বদলানো যাবে না।</p>;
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
            অর্ডার বাতিল করুন
          </Button>
        ) : null}
      </form>
      {cancelling ? (
        <form action={action} className="grid gap-2 rounded-md border border-destructive/30 p-3">
          <input type="hidden" name="orderId" value={orderId} />
          <input type="hidden" name="number" value={number} />
          <input type="hidden" name="to" value="cancelled" />
          <label className="grid gap-1 text-sm">
            বাতিলের কারণ
            <input
              name="note"
              required
              minLength={3}
              maxLength={500}
              className="h-9 rounded-md border border-input bg-background px-3"
              placeholder="যেমন: গ্রাহক বাতিল করতে বলেছেন"
            />
          </label>
          <p className="text-xs text-muted-foreground">সংরক্ষিত স্টক ফেরত যাবে এবং কুপনের ব্যবহার ফিরিয়ে দেওয়া হবে।</p>
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="destructive" disabled={pending}>
              অর্ডার বাতিল করুন
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setCancelling(false)}>
              অর্ডার রাখুন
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
        ভেতরের নোট
      </label>
      <textarea
        id="note-body"
        name="body"
        rows={2}
        maxLength={4000}
        required
        placeholder="ভেতরের নোট লিখুন। গ্রাহক এগুলো কখনো দেখেন না।"
        className="rounded-md border border-input bg-background px-3 py-2 text-sm"
      />
      <div className="flex items-center gap-3">
        <Button type="submit" size="sm" variant="outline" disabled={pending}>
          নোট যোগ করুন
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
              {pending ? "বুক হচ্ছে…" : `${c.name} দিয়ে বুক করুন`}
            </Button>
          ))}
        </form>
      ) : (
        <p className="text-muted-foreground">এখান থেকে কুরিয়ার বুক করতে সার্ভারে Steadfast বা Pathao-র কী যোগ করুন।</p>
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
        {pending ? "দেখা হচ্ছে…" : "অবস্থা দেখুন"}
      </Button>
      <Result state={state} />
    </form>
  );
}
