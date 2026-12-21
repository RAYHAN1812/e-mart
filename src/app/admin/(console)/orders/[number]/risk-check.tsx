"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { Ban, CheckCircle2, FileWarning, PackageCheck, RefreshCw, Undo2 } from "lucide-react";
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
  // Opening the order runs only our own check (our database). Steadfast has a small lookup quota, so it is asked
  // only when an admin clicks.
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    run();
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

      <SteadfastCard ext={ext} pending={extPending} onCheck={() => runExternal(ext != null)} />
    </div>
  );
}

const pct = (n: number | null) => (n == null ? "–" : `${n}%`);
const clamp = (n: number | null) => Math.max(0, Math.min(100, n ?? 0));

/** Circular progress: the arc is the delivered share, drawn in a stroke the colour of "delivered". */
function Ring({ value }: { value: number | null }) {
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-20 shrink-0" role="img" aria-label={`Delivered ${pct(value)}`}>
      <svg viewBox="0 0 80 80" className="size-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" strokeWidth="8" className="stroke-secondary" />
        <circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          strokeWidth="8"
          strokeLinecap="round"
          className="stroke-success"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamp(value) / 100)}
        />
      </svg>
      <span className="tabular absolute inset-0 grid place-items-center text-sm font-semibold">{pct(value)}</span>
    </div>
  );
}

const tileTone = {
  success: { box: "border-success/30 bg-success/5", icon: "text-success", bar: "bg-success" },
  warning: { box: "border-warning/30 bg-warning/5", icon: "text-warning", bar: "bg-warning" },
  destructive: { box: "border-destructive/30 bg-destructive/5", icon: "text-destructive", bar: "bg-destructive" },
} as const;

function Tile({
  tone,
  icon: Icon,
  label,
  value,
  sub,
  percent,
}: {
  tone: keyof typeof tileTone;
  icon: typeof Ban;
  label: string;
  value: string;
  sub?: string;
  percent: number | null;
}) {
  const t = tileTone[tone];
  return (
    <div className={`min-w-0 rounded-lg border p-3 ${t.box}`}>
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon className={`size-3.5 shrink-0 ${t.icon}`} aria-hidden="true" />
        {label}
      </p>
      <p className="tabular mt-1 text-xl font-semibold">{value}</p>
      {sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null}
      <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-secondary" aria-hidden="true">
        <span className={`block h-full rounded-full ${t.bar}`} style={{ width: `${clamp(percent)}%` }} />
      </span>
    </div>
  );
}

export function SteadfastCard({
  ext,
  pending,
  onCheck,
}: {
  ext: ExternalRisk | null;
  pending: boolean;
  /** Click handler: the first click may reuse a saved answer; later clicks always ask Steadfast again. */
  onCheck: () => void;
}) {
  const d = ext && ext.ok ? ext.data : null;
  const empty =
    d != null &&
    d.deliveryRatio == null &&
    d.cancellationRatio == null &&
    d.returnRatio == null &&
    !d.deliveredCount &&
    !d.cancelledCount &&
    !d.totalReports;
  return (
    <section
      aria-label="Steadfast customer history"
      className="space-y-4 rounded-xl border border-l-4 border-l-accent bg-card p-3 shadow-xs sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-semibold">Steadfast customer history</h3>
          <p className="text-xs text-muted-foreground">How other merchants&apos; parcels to this number ended</p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="min-h-10 w-full sm:w-auto"
          onClick={onCheck}
          disabled={pending}
        >
          <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden="true" />
          {pending ? "Asking Steadfast…" : ext ? "Refresh from Steadfast" : "Check Steadfast history"}
        </Button>
      </div>

      {!pending && !ext ? (
        <p className="rounded-lg bg-secondary p-3 text-muted-foreground">
          Not checked yet. Steadfast lookups are limited, so this only runs when you click.
        </p>
      ) : null}

      {pending && !ext ? (
        <div className="space-y-3" role="status" aria-label="Loading Steadfast history">
          <div className="h-20 animate-pulse rounded-lg bg-secondary" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-secondary" />
            ))}
          </div>
        </div>
      ) : null}

      {ext && !ext.ok ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-destructive">
          <FileWarning className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {ext.error}
        </p>
      ) : null}

      {ext && ext.ok && empty ? (
        <p className="rounded-lg bg-secondary p-3 text-muted-foreground">
          Steadfast has no delivery history for this number yet.
        </p>
      ) : null}

      {ext && ext.ok && d && !empty ? (
        <div className="space-y-3" aria-live="polite">
          <div className="flex items-center gap-4 rounded-lg bg-secondary/60 p-3">
            <Ring value={d.deliveryRatio} />
            <div className="min-w-0">
              <p className="font-medium">Delivered share</p>
              <p className="text-xs text-muted-foreground">
                {d.deliveredCount != null ? `${d.deliveredCount} delivered` : "Delivered count not provided"}
                {d.cancelledCount != null ? ` · ${d.cancelledCount} cancelled` : ""}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Tile
              tone="success"
              icon={CheckCircle2}
              label="Delivered"
              value={pct(d.deliveryRatio)}
              sub={d.deliveredCount != null ? `${d.deliveredCount} parcels` : undefined}
              percent={d.deliveryRatio}
            />
            <Tile
              tone="warning"
              icon={Ban}
              label="Cancelled"
              value={pct(d.cancellationRatio)}
              sub={d.cancelledCount != null ? `${d.cancelledCount} parcels` : undefined}
              percent={d.cancellationRatio}
            />
            <Tile tone="destructive" icon={Undo2} label="Returned" value={pct(d.returnRatio)} percent={d.returnRatio} />
            <div className="min-w-0 rounded-lg border p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <PackageCheck className="size-3.5 shrink-0" aria-hidden="true" />
                Total parcels
              </p>
              <p className="mt-1 text-xl font-semibold break-words">
                {d.volumeRange ?? d.volumeBand ?? "Not provided"}
              </p>
            </div>
            <div className="min-w-0 rounded-lg border p-3">
              <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <FileWarning className="size-3.5 shrink-0" aria-hidden="true" />
                Merchant reports
              </p>
              <p className="tabular mt-1 text-xl font-semibold">{d.totalReports ?? "Not provided"}</p>
              {d.doubtfulReports ? <p className="text-xs text-warning">Some reports are marked doubtful</p> : null}
            </div>
          </div>
          {d.fraudCategories.length ? (
            <p className="text-xs text-muted-foreground">Report categories: {d.fraudCategories.join(", ")}</p>
          ) : null}
        </div>
      ) : null}

      {ext && ext.ok ? (
        <p className="text-xs text-muted-foreground">
          Source: Steadfast merchant API. Last checked {when(ext.checkedAt)}. Saved answers are reused for up to 6 hours
          to protect Steadfast&apos;s lookup limit.
        </p>
      ) : null}
    </section>
  );
}
