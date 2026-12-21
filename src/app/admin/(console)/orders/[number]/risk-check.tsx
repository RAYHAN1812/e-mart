"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { DeliveryBars } from "@/components/admin/delivery-bars";
import { Button } from "@/components/ui/button";
import type { ExternalRisk, RiskResult } from "@/lib/admin/risk-check";
import { checkExternalSteadfast, checkRisk, refreshExternalSteadfast } from "./risk-actions";

const tone = {
  no_history: "text-muted-foreground",
  low: "text-success",
  medium: "text-warning",
  high: "text-destructive",
} as const;
const label = { no_history: "No history yet", low: "Low risk", medium: "Medium risk", high: "High risk" } as const;

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });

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
  const runExternal = (fresh = false) =>
    startExt(async () => {
      setExt(await (fresh ? refreshExternalSteadfast(phone) : checkExternalSteadfast(phone)));
    });
  // Opening the order starts both checks in the background; the order page has already rendered by then.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
    runExternal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const share = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : null);
  return (
    <div className="space-y-4 text-sm">
      <p className="rounded-md bg-secondary p-2 text-xs text-muted-foreground">
        Advice only. A score never cancels or blocks an order by itself; check with the customer when in doubt.
      </p>
      <section aria-label="Sadid Mart history" className="space-y-3 rounded-lg border border-l-4 border-l-primary p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Sadid Mart history</h3>
          <span className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">Our own records only</span>
        </div>
        {pending && !res ? <p className="animate-pulse text-muted-foreground">Checking our records…</p> : null}
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : null}
        {res ? (
          <div className="space-y-3" aria-live="polite">
            <p className={`font-medium ${tone[res.level]}`}>
              {label[res.level]}
              {res.successRate != null ? ` · ${res.successRate}% of finished orders delivered` : ""}
            </p>
            <p className="text-muted-foreground">
              Orders: {res.orders.total}, delivered {res.orders.delivered}, cancelled {res.orders.cancelled}, returned{" "}
              {res.orders.returned}
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              {res.couriers.map((c) => (
                <div key={c.courier} className="space-y-2 rounded-md bg-muted/40 p-3">
                  <p className="font-medium capitalize">
                    {c.courier} <span className="font-normal text-muted-foreground">· {c.total} parcels</span>
                  </p>
                  <DeliveryBars
                    title={`${c.courier} parcels booked from this shop`}
                    bars={[
                      {
                        key: "delivered",
                        label: "Delivered",
                        percent: share(c.delivered, c.total),
                        count: c.delivered,
                      },
                      {
                        key: "cancelled",
                        label: "Cancelled",
                        percent: share(c.cancelled, c.total),
                        count: c.cancelled,
                      },
                      { key: "returned", label: "Returned", percent: share(c.returned, c.total), count: c.returned },
                    ]}
                  />
                  <p className="text-xs text-muted-foreground">
                    Failed {c.failed}, on the way {c.inTransit}
                  </p>
                </div>
              ))}
            </div>
            {!res.couriers.length ? (
              <p className="text-muted-foreground">No Steadfast or Pathao parcels booked for this number yet.</p>
            ) : null}
          </div>
        ) : null}
        <Button type="button" size="sm" variant="outline" onClick={run} disabled={pending}>
          {pending ? "Checking…" : "Refresh"}
        </Button>
      </section>

      <section
        aria-label="External courier history"
        className="space-y-3 rounded-lg border border-l-4 border-l-accent p-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-medium">Other merchants (external)</h3>
          <span className="rounded bg-secondary px-2 py-0.5 text-xs text-muted-foreground">
            From each courier, shown separately
          </span>
        </div>

        <div className="space-y-2 rounded-md bg-muted/40 p-3">
          <p className="font-medium">Steadfast</p>
          {extPending && !ext ? <p className="animate-pulse text-muted-foreground">Asking Steadfast…</p> : null}
          {ext && !ext.ok ? (
            <p role="alert" className="text-destructive">
              {ext.error}
            </p>
          ) : null}
          {ext && ext.ok ? (
            <div className="space-y-2" aria-live="polite">
              <DeliveryBars
                title="Steadfast network history for this number"
                bars={[
                  {
                    key: "delivered",
                    label: "Delivered",
                    percent: ext.data.deliveryRatio,
                    count: ext.data.deliveredCount,
                  },
                  {
                    key: "cancelled",
                    label: "Cancelled",
                    percent: ext.data.cancellationRatio,
                    count: ext.data.cancelledCount,
                  },
                  { key: "returned", label: "Returned", percent: ext.data.returnRatio },
                ]}
              />
              <p className="text-muted-foreground">
                Total parcels: {ext.data.volumeRange ?? ext.data.volumeBand ?? "not provided by Steadfast"}
                {ext.data.totalReports != null ? ` · merchant reports ${ext.data.totalReports}` : ""}
                {ext.data.doubtfulReports ? " · some reports are marked doubtful" : ""}
                {ext.data.fraudCategories.length ? ` · ${ext.data.fraudCategories.join(", ")}` : ""}
              </p>
              <p className="text-xs text-muted-foreground">
                Source: {ext.source}. Checked {when(ext.checkedAt)}. Repeat visits show this saved answer for up to 6
                hours to protect Steadfast&apos;s lookup limit.
              </p>
            </div>
          ) : null}
          <Button type="button" size="sm" variant="outline" onClick={() => runExternal(true)} disabled={extPending}>
            {extPending ? "Asking Steadfast…" : "Refresh from Steadfast"}
          </Button>
        </div>

        <div className="rounded-md bg-muted/40 p-3">
          <p className="font-medium">Pathao</p>
          <p className="text-muted-foreground">
            Not available. Pathao&apos;s official merchant API has no customer-history lookup, and this page never logs
            into merchant accounts or scrapes courier websites.
          </p>
        </div>

        <div className="rounded-md bg-muted/40 p-3">
          <p className="font-medium">RedX</p>
          <p className="text-muted-foreground">
            Not available. No documented RedX customer-history API was found, and no RedX account is connected.
          </p>
        </div>
      </section>
    </div>
  );
}
