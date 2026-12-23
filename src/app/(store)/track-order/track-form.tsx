"use client";
import { displayOrderNumber } from "@/lib/order-number";
import { payMethod, payStatus } from "@/lib/payment-labels";
import Link from "next/link";
import { useActionState } from "react";
import { Check, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatBDT } from "@/lib/money";
import { orderStatusLabel, type OrderStatus } from "@/lib/order-status";
import { cn } from "@/lib/utils";
import { trackOrder, type TrackState } from "./actions";

const journey: OrderStatus[] = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
];
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "Asia/Dhaka",
  });

export function TrackForm({ initialNumber = "" }: { initialNumber?: string }) {
  const [state, action, pending] = useActionState<TrackState, FormData>(trackOrder, {});
  const order = state.order;
  const reached = new Map((order?.history ?? []).map((h) => [h.status, h.at]));
  const offPath = order && !journey.includes(order.status);

  return (
    <div className="grid gap-10 lg:grid-cols-[360px_1fr]">
      <form action={action} className="grid h-fit gap-4 rounded-xl border p-5">
        <div className="grid gap-1.5">
          <Label htmlFor="number">Order number</Label>
          <Input
            id="number"
            name="number"
            placeholder="#10001"
            defaultValue={state.values?.number ?? initialNumber}
            required
            autoComplete="off"
            className="uppercase"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="phone">Mobile number</Label>
          <Input
            id="phone"
            name="phone"
            type="tel"
            inputMode="tel"
            placeholder="01XXXXXXXXX"
            defaultValue={state.values?.phone}
            required
            autoComplete="tel"
          />
        </div>
        {state.error ? (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? "Checking…" : "Track your order"}
        </Button>
      </form>

      <div aria-live="polite">
        {order ? (
          <section className="rounded-xl border p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-display text-2xl">Order {displayOrderNumber(order.number)}</h2>
              <p className="text-sm text-muted-foreground">Placed {when(order.placed_at)}</p>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {formatBDT(order.grand_total)}, {payMethod(order.payment_method)}, {payStatus(order.payment_status)}
            </p>
            {offPath ? (
              <p className="mt-6 rounded-lg bg-destructive/10 p-4 font-medium text-destructive">
                This order is {orderStatusLabel[order.status]}.
              </p>
            ) : (
              <ol className="mt-6 space-y-0">
                {journey.map((s, i) => {
                  const done = reached.has(s) || journey.indexOf(order.status) >= i;
                  const current = order.status === s;
                  return (
                    <li key={s} className="relative flex gap-4 pb-6 last:pb-0">
                      {i < journey.length - 1 ? (
                        <span
                          className={cn(
                            "absolute top-7 left-[13px] h-[calc(100%-1.5rem)] w-0.5",
                            done && journey.indexOf(order.status) > i ? "bg-primary" : "bg-border",
                          )}
                          aria-hidden="true"
                        />
                      ) : null}
                      <span
                        className={cn(
                          "grid size-7 shrink-0 place-items-center rounded-full border-2",
                          done ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background",
                        )}
                      >
                        {done ? <Check className="size-4" aria-hidden="true" /> : null}
                      </span>
                      <div className="pt-0.5">
                        <p className={cn(current ? "font-semibold" : done ? "" : "text-muted-foreground")}>
                          {orderStatusLabel[s]} {current ? <span className="sr-only">(current status)</span> : null}
                        </p>
                        {reached.get(s) ? (
                          <p className="text-sm text-muted-foreground">{when(reached.get(s)!)}</p>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
            {order.shipments?.length ? (
              <ul className="mt-6 space-y-2 border-t pt-4 text-sm">
                {order.shipments.map((s, i) => (
                  <li key={i} className="flex flex-wrap items-center gap-2">
                    <span className="font-medium capitalize">{s.courier}</span>
                    {s.tracking_code ? <span className="text-muted-foreground">Tracking {s.tracking_code}</span> : null}
                    {s.tracking_url?.startsWith("https://") ? (
                      <a
                        href={s.tracking_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-primary hover:underline"
                      >
                        Courier tracking <ExternalLink className="size-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : null}
          </section>
        ) : (
          <p className="text-muted-foreground">
            Enter the order number you saw when you finished ordering, and the mobile number you ordered with. Lost the
            number?{" "}
            <Link href="/contact" className="text-primary underline underline-offset-2">
              Contact us
            </Link>
            .
          </p>
        )}
      </div>
    </div>
  );
}
