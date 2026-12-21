"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { FileWarning, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FraudCheckState } from "@/lib/admin/fraudchecker";
import type { FraudCheckerCourier } from "@/lib/fraudchecker/parse";
import { checkFraudRisk, peekFraudCheck } from "./risk-actions";

const NP = "Not provided";
const text = (n: number | null) => (n == null ? NP : String(n));
const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Dhaka" });

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0 rounded-lg border p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={`tabular mt-1 text-xl font-semibold break-words ${value === NP ? "text-base text-muted-foreground" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}

function CourierBox({ name, c }: { name: string; c: FraudCheckerCourier | null }) {
  return (
    <div className="rounded-lg border p-3">
      <p className="font-medium">{name}</p>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        {(
          [
            ["Total", c?.total ?? null],
            ["Delivered", c?.delivered ?? null],
            ["Cancelled", c?.cancelled ?? null],
          ] as const
        ).map(([label, v]) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className={`tabular font-semibold ${v == null ? "text-xs font-normal text-muted-foreground" : ""}`}>
              {text(v)}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/**
 * FraudChecker.link aggregated history for the order's phone number. Never calls FraudChecker by itself: on open it
 * only reads our saved copy; an admin's click makes the (limited) lookup. Advice only, it never changes an order.
 */
export function FraudCheckerCard({ phone }: { phone: string }) {
  const [state, setState] = useState<FraudCheckState | null>(null);
  const [pending, start] = useTransition();
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void peekFraudCheck(phone).then(setState);
  }, [phone]);
  const run = (fresh: boolean) =>
    start(async () => {
      setState(await checkFraudRisk(phone, fresh));
    });
  return <FraudCheckerView state={state} pending={pending} onRun={run} />;
}

/** The card itself. `state` is null while looking for a saved result. */
export function FraudCheckerView({
  state,
  pending,
  onRun,
}: {
  state: FraudCheckState | null;
  pending: boolean;
  onRun: (fresh: boolean) => void;
}) {
  const ok = state?.state === "ok" ? state : null;
  const d = ok?.data;
  return (
    <section
      aria-label="FraudChecker Risk Analysis"
      className="space-y-4 rounded-xl border border-l-4 border-l-violet-500 bg-card p-3 shadow-xs sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="size-4 text-violet-600" aria-hidden="true" />
            FraudChecker Risk Analysis
          </h3>
          <p className="text-xs text-muted-foreground">
            Parcel history for this number across couriers, from FraudChecker.link
          </p>
        </div>
        {state ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="min-h-10 w-full sm:w-auto"
            onClick={() => onRun(ok != null)}
            disabled={pending}
          >
            <RefreshCw className={`size-4 ${pending ? "animate-spin" : ""}`} aria-hidden="true" />
            {pending ? "Checking…" : ok ? "Refresh Fraud Check" : "Check Fraud Risk"}
          </Button>
        ) : null}
      </div>

      {!state ? (
        <div
          className="h-16 animate-pulse rounded-lg bg-secondary"
          role="status"
          aria-label="Looking for a saved result"
        />
      ) : null}

      {state?.state === "none" && !pending ? (
        <p className="rounded-lg bg-secondary p-3 text-muted-foreground">
          No saved result for this number. FraudChecker lookups are limited, so this only runs when you click.
        </p>
      ) : null}

      {pending && !ok ? (
        <div className="space-y-3" role="status" aria-label="Checking FraudChecker">
          <div className="h-16 animate-pulse rounded-lg bg-secondary" />
          <div className="h-24 animate-pulse rounded-lg bg-secondary" />
        </div>
      ) : null}

      {state?.state === "error" ? (
        <p role="alert" className="flex items-start gap-2 rounded-lg bg-destructive/10 p-3 text-destructive">
          <FileWarning className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {state.error}
        </p>
      ) : null}

      {ok && d ? (
        <div className="space-y-3" aria-live="polite">
          <div className="rounded-lg bg-violet-50 p-3">
            <p className="text-xs text-muted-foreground">Risk status (as returned by FraudChecker)</p>
            <p className="mt-0.5 text-lg font-semibold break-words">{d.riskStatus ?? NP}</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Total parcels" value={text(d.totalParcels)} />
            <Stat label="Delivered" value={text(d.totalDelivered)} />
            <Stat label="Cancelled" value={text(d.totalCancelled)} />
            <Stat label="Delivery rate" value={d.deliveryRate == null ? NP : `${d.deliveryRate}%`} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <CourierBox name="Pathao" c={d.pathao} />
            <CourierBox name="Steadfast" c={d.steadfast} />
          </div>
          <p className="text-xs text-muted-foreground">
            Source: {ok.source}. Last checked {when(ok.checkedAt)}
            {ok.fromCache ? " (saved copy, reused for up to 6 hours)" : ""}. Advice only: a risk status never cancels or
            changes an order.
          </p>
        </div>
      ) : null}
    </section>
  );
}
