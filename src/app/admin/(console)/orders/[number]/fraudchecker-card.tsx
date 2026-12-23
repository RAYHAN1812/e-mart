"use client";
import { useEffect, useRef, useState } from "react";
import { FileWarning, ShieldAlert } from "lucide-react";
import type { FraudCheckState } from "@/lib/admin/fraudchecker";
import { calculatedDeliveryRate, type FraudCheckerCourier } from "@/lib/fraudchecker/parse";
import { NO_ANSWER } from "@/lib/try-action";
import { checkFraudRisk } from "./risk-load";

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

/** One request per phone at a time, however many components or renders ask for it. */
const loads = new Map<string, Promise<FraudCheckState>>();
function load(phone: string): Promise<FraudCheckState> {
  let p = loads.get(phone);
  if (!p) {
    p = checkFraudRisk(phone)
      .catch(() => ({ state: "error" as const, source: "FraudChecker", error: NO_ANSWER }))
      .finally(() => loads.delete(phone));
    loads.set(phone, p);
  }
  return p;
}

/**
 * FraudChecker.link aggregated history for the order's phone number. Loads on its own when the order opens, from the
 * server's saved 6-hour copy when there is one. Advice only: it never changes an order.
 */
export function FraudCheckerCard({ phone }: { phone: string }) {
  const [state, setState] = useState<FraudCheckState | null>(null);
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void load(phone).then(setState);
  }, [phone]);
  return <FraudCheckerView state={state} />;
}

/** The card itself. `state` is null while loading. */
export function FraudCheckerView({ state }: { state: FraudCheckState | null }) {
  const ok = state?.state === "ok" ? state : null;
  const d = ok?.data;
  return (
    <section
      aria-label="FraudChecker risk analysis"
      className="space-y-4 rounded-xl border border-l-4 border-l-violet-500 bg-card p-3 shadow-xs sm:p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="size-4 text-violet-600" aria-hidden="true" />
            FraudChecker risk analysis
          </h3>
          <p className="text-xs text-muted-foreground">
            Parcel history for this number across couriers, from FraudChecker.link
          </p>
        </div>
      </div>

      {!state ? (
        <div className="space-y-3" role="status" aria-label="Loading FraudChecker analysis">
          <div className="h-16 animate-pulse rounded-lg bg-secondary" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-lg bg-secondary" />
            ))}
          </div>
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
            <Stat
              label="Delivery rate (from FraudChecker)"
              value={d.deliveryRate == null ? NP : `${d.deliveryRate}%`}
            />
          </div>
          {d.deliveryRate == null && calculatedDeliveryRate(d) != null ? (
            <p className="text-sm">
              Calculated from FraudChecker&apos;s totals ({d.totalDelivered} delivered of {d.totalParcels} parcels):{" "}
              <strong className="tabular">{calculatedDeliveryRate(d)}%</strong>{" "}
              <span className="text-xs text-muted-foreground">(FraudChecker did not send its own rate)</span>
            </p>
          ) : null}
          {d.couriers.length ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {d.couriers.map((c) => (
                <CourierBox key={c.name} name={c.name} c={c} />
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Courier breakdown: {NP}</p>
          )}
          <p className="text-xs text-muted-foreground">
            Source: {ok.source}. Last checked {when(ok.checkedAt)}. Saved answers are reused for up to 6 hours. Advice
            only: a risk status never cancels or changes an order.
          </p>
        </div>
      ) : null}
    </section>
  );
}
