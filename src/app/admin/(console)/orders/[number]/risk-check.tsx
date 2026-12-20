"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { RiskResult } from "@/lib/admin/risk-check";
import { checkRisk } from "./risk-actions";

const tone = {
  no_history: "text-muted-foreground",
  low: "text-success",
  medium: "text-warning",
  high: "text-destructive",
} as const;
const label = { no_history: "No history yet", low: "Low risk", medium: "Medium risk", high: "High risk" } as const;

export function RiskCheck({ phone }: { phone: string }) {
  const [res, setRes] = useState<RiskResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const run = () =>
    start(async () => {
      setError("");
      const r = await checkRisk(phone);
      if ("error" in r) {
        setRes(null);
        setError(r.error);
      } else setRes(r);
    });
  return (
    <div className="space-y-2 text-sm">
      <Button type="button" size="sm" variant="outline" onClick={run} disabled={pending}>
        {pending ? "Checking…" : res || error ? "Check again" : "Delivery Risk Check"}
      </Button>
      {error ? (
        <p role="alert" className="text-destructive">
          {error}
        </p>
      ) : null}
      {res ? (
        <div className="space-y-1.5" aria-live="polite">
          <p className={`font-medium ${tone[res.level]}`}>
            {label[res.level]}
            {res.successRate != null ? ` · ${res.successRate}% of finished orders delivered` : ""}
          </p>
          <p className="text-muted-foreground">
            Orders: {res.orders.total}, delivered {res.orders.delivered}, cancelled {res.orders.cancelled}, returned{" "}
            {res.orders.returned}
          </p>
          {res.couriers.map((c) => (
            <p key={c.courier} className="text-muted-foreground">
              <span className="font-medium text-foreground capitalize">{c.courier}</span>: {c.total} parcels, delivered{" "}
              {c.delivered}, returned {c.returned}, cancelled {c.cancelled}, failed {c.failed}, on the way {c.inTransit}
            </p>
          ))}
          {!res.couriers.length ? (
            <p className="text-muted-foreground">No Steadfast or Pathao parcels booked for this number yet.</p>
          ) : null}
        </div>
      ) : null}
      <p className="text-xs text-muted-foreground">
        Based on parcels this shop booked. Steadfast and Pathao don&apos;t offer an official API for a customer&apos;s
        history across other shops.
      </p>
    </div>
  );
}
