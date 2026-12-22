import { Badge } from "@/components/ui/badge";
import { bnDateTime } from "@/lib/bn";
import type { Verification } from "@/lib/checkout/verification";
import { calculatedDeliveryRate } from "@/lib/fraudchecker/parse";

const dash = "Not provided";
const n = (v: number | null | undefined) => (v == null ? dash : String(v));
const pct = (v: number | null | undefined) => (v == null ? dash : `${v}%`);

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-muted-foreground">{k}</dt>
      <dd className="text-right">{v}</dd>
    </div>
  );
}

/**
 * Staff-only. Each provider has its own block with its own numbers; nothing is added or averaged together, and a value
 * the provider didn't send says "Not provided" rather than 0.
 */
export function VerificationSummary({ v }: { v: Verification | null }) {
  if (!v)
    return (
      <p className="text-sm text-muted-foreground">
        No automatic check was run for this order (checkout verification was off, or it was placed before it existed).
      </p>
    );
  const sf = v.steadfast;
  const fc = v.fraudchecker;
  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={v.decision === "hold" ? "warning" : "success"}>
          {v.decision === "hold" ? "Held for review" : "Passed the rules"}
        </Badge>
        <span className="text-xs text-muted-foreground">
          {v.phone} · Checked {bnDateTime(v.verifiedAt)} · Minimum Steadfast rate then: {v.rules.minSteadfastRate}%
        </span>
      </div>
      {v.reasons.length ? (
        <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
          {v.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      ) : null}
      <section className="rounded-md border p-3">
        <h3 className="mb-1 font-medium">Steadfast</h3>
        {sf.state === "ok" ? (
          <dl className="space-y-0.5">
            <Row k="Delivery success rate" v={pct(sf.ratePct)} />
            <Row
              k="Where the rate comes from"
              v={
                sf.basis === "provider_delivery_ratio"
                  ? "Steadfast's own delivery_ratio"
                  : sf.basis === "derived_from_counts"
                    ? "Calculated: delivered ÷ (delivered + cancelled)"
                    : dash
              }
            />
            <Row k="Delivered" v={n(sf.delivered)} />
            <Row k="Cancelled" v={n(sf.cancelled)} />
            <Row
              k="Total completed (delivered + cancelled)"
              v={sf.delivered != null && sf.cancelled != null ? String(sf.delivered + sf.cancelled) : dash}
            />
            <Row k="Cancellation rate (Steadfast's own)" v={pct(sf.cancellationRatio)} />
            <Row k="Return rate (Steadfast's own)" v={pct(sf.returnRatio)} />
            <Row k="Total reports" v={n(sf.totalReports)} />
            <Row k="Last looked up" v={bnDateTime(sf.checkedAt)} />
            <Row k="Provider status" v="Answered" />
          </dl>
        ) : (
          <p className="text-destructive">Unavailable: {sf.error}</p>
        )}
      </section>
      <section className="rounded-md border p-3">
        <h3 className="mb-1 font-medium">FraudChecker.link</h3>
        {fc.state === "ok" ? (
          <dl className="space-y-0.5">
            <Row k="Risk status (as returned)" v={fc.data.riskStatus ?? dash} />
            <Row k="Delivery rate (as returned)" v={pct(fc.data.deliveryRate)} />
            {fc.data.deliveryRate == null && calculatedDeliveryRate(fc.data) != null ? (
              <Row k="Calculated from its totals (not sent)" v={`${calculatedDeliveryRate(fc.data)}%`} />
            ) : null}
            <Row k="Total parcels" v={n(fc.data.totalParcels)} />
            <Row k="Delivered" v={n(fc.data.totalDelivered)} />
            <Row k="Cancelled" v={n(fc.data.totalCancelled)} />
            {fc.data.couriers.map((c) => (
              <Row
                key={c.name}
                k={c.name}
                v={`${n(c.delivered)} delivered / ${n(c.cancelled)} cancelled / ${n(c.total)} total`}
              />
            ))}
            <Row k="Last looked up" v={bnDateTime(fc.checkedAt)} />
            <Row k="Provider status" v="Answered" />
          </dl>
        ) : fc.state === "disabled" ? (
          <p className="text-muted-foreground">Turned off in the rules.</p>
        ) : (
          <p className="text-destructive">Unavailable: {fc.error}</p>
        )}
      </section>
      <section className="rounded-md border p-3">
        <h3 className="mb-1 font-medium">Pathao</h3>
        <p className="text-muted-foreground">Not checked: Pathao has no documented customer-history service.</p>
      </section>
    </div>
  );
}
