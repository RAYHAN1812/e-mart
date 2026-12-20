"use client";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import type { ExternalRisk, RiskResult } from "@/lib/admin/risk-check";
import { checkExternalSteadfast, checkRisk } from "./risk-actions";

const tone = {
  no_history: "text-muted-foreground",
  low: "text-success",
  medium: "text-warning",
  high: "text-destructive",
} as const;
const label = { no_history: "No history yet", low: "Low risk", medium: "Medium risk", high: "High risk" } as const;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });
const pct = (n: number | null) => (n == null ? "–" : `${n}%`);

export function RiskCheck({ phone }: { phone: string }) {
  const [res, setRes] = useState<RiskResult | null>(null);
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  const [ext, setExt] = useState<ExternalRisk | null>(null);
  const [extPending, startExt] = useTransition();
  const run = () =>
    start(async () => {
      setError("");
      const r = await checkRisk(phone);
      if ("error" in r) {
        setRes(null);
        setError(r.error);
      } else setRes(r);
    });
  const runExternal = () =>
    startExt(async () => {
      setExt(await checkExternalSteadfast(phone));
    });
  return (
    <div className="space-y-4 text-sm">
      <section aria-label="Sadid Mart history" className="space-y-2 rounded-lg border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Sadid Mart history</h3>
          <span className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">Our own records only</span>
        </div>
        <Button type="button" size="sm" variant="outline" onClick={run} disabled={pending}>
          {pending ? "Checking…" : res || error ? "Check again" : "Delivery Risk Check"}
        </Button>
        {error ? (
          <p role="alert" className="text-destructive">
            {error}{" "}
            <button type="button" className="underline" onClick={run}>
              Retry
            </button>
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
                <span className="font-medium text-foreground capitalize">{c.courier}</span>: {c.total} parcels,
                delivered {c.delivered}, returned {c.returned}, cancelled {c.cancelled}, failed {c.failed}, on the way{" "}
                {c.inTransit}
              </p>
            ))}
            {!res.couriers.length ? (
              <p className="text-muted-foreground">No Steadfast or Pathao parcels booked for this number yet.</p>
            ) : null}
          </div>
        ) : null}
      </section>

      <section aria-label="External courier history" className="space-y-3 rounded-lg border p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Other merchants (external)</h3>
          <span className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
            From the courier, not from this shop
          </span>
        </div>

        <div className="space-y-2 rounded-md bg-muted/40 p-3">
          <p className="font-medium">Steadfast</p>
          <Button type="button" size="sm" variant="outline" onClick={runExternal} disabled={extPending}>
            {extPending ? "Asking Steadfast…" : ext ? "Check again" : "Check Steadfast network history"}
          </Button>
          {ext && !ext.ok ? (
            <p role="alert" className="text-destructive">
              {ext.error}
            </p>
          ) : null}
          {ext && ext.ok ? (
            <div className="space-y-1" aria-live="polite">
              <p>
                Delivered {pct(ext.data.deliveryRatio)} · Cancelled {pct(ext.data.cancellationRatio)} · Returned{" "}
                {pct(ext.data.returnRatio)}
              </p>
              <p className="text-muted-foreground">
                Parcel volume: {ext.data.volumeBand ?? "unknown"}
                {ext.data.volumeRange ? ` (${ext.data.volumeRange})` : ""}
                {ext.data.deliveredCount != null ? ` · delivered ${ext.data.deliveredCount}` : ""}
                {ext.data.cancelledCount != null ? ` · cancelled ${ext.data.cancelledCount}` : ""}
              </p>
              <p className="text-muted-foreground">
                Merchant reports: {ext.data.totalReports ?? "–"}
                {ext.data.doubtfulReports ? " · some reports are marked doubtful" : ""}
                {ext.data.fraudCategories.length ? ` · ${ext.data.fraudCategories.join(", ")}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                Source: {ext.source}. Checked {when(ext.checkedAt)}; a repeat check within a few hours shows this saved
                answer to protect Steadfast&apos;s lookup limit.
              </p>
            </div>
          ) : null}
        </div>

        <div className="rounded-md bg-muted/40 p-3">
          <p className="font-medium">Pathao</p>
          <p className="text-muted-foreground">
            Not available. Pathao&apos;s merchant API has no customer-history lookup, and this page never logs into
            merchant accounts or scrapes courier websites.
          </p>
        </div>
      </section>
    </div>
  );
}
