import type { SteadfastFraudScore } from "@/lib/couriers/steadfast";
import type { FraudCheckerResult } from "@/lib/fraudchecker/parse";
import type { VerificationSettings } from "./verification-settings";

/** What the checkout learned about a phone number. Each provider stays in its own block; nothing is merged or invented. */
export type SteadfastPart =
  | {
      state: "ok";
      /** The provider's own delivery_ratio when it sent one, else delivered / (delivered + cancelled) from its counts. */
      ratePct: number | null;
      basis: "provider_delivery_ratio" | "derived_from_counts" | null;
      delivered: number | null;
      cancelled: number | null;
      totalReports: number | null;
      /** Provider's own percentages, when it sent them. Absent on results saved before these were kept. */
      cancellationRatio?: number | null;
      returnRatio?: number | null;
      checkedAt: string;
    }
  | { state: "unavailable"; error: string };

export type FraudCheckerPart =
  | { state: "ok"; data: FraudCheckerResult; checkedAt: string }
  | { state: "unavailable"; error: string }
  | { state: "disabled" };

export type Verification = {
  version: 1;
  verifiedAt: string;
  phone: string;
  /** The settings in force at that moment, kept so the decision can be explained later. */
  rules: Pick<
    VerificationSettings,
    "minSteadfastRate" | "onLowRate" | "onNoHistory" | "onSteadfastUnavailable" | "onFraudCheckerUnavailable"
  >;
  steadfast: SteadfastPart;
  fraudchecker: FraudCheckerPart;
  /** Pathao has no documented customer-history API, so it is never called. */
  pathao: { state: "not_supported" };
  decision: "pass" | "hold";
  reasons: string[];
};

export const NO_HISTORY_REASON = "Steadfast has no delivery history for this number.";

export function steadfastPart(score: SteadfastFraudScore, checkedAt: string): SteadfastPart {
  const d = score.deliveredCount;
  const c = score.cancelledCount;
  let ratePct = score.deliveryRatio;
  let basis: "provider_delivery_ratio" | "derived_from_counts" | null =
    ratePct != null ? "provider_delivery_ratio" : null;
  if (ratePct == null && d != null && c != null && d + c > 0) {
    ratePct = Math.round((d / (d + c)) * 10000) / 100;
    basis = "derived_from_counts";
  }
  return {
    state: "ok",
    ratePct,
    basis,
    delivered: d,
    cancelled: c,
    totalReports: score.totalReports,
    cancellationRatio: score.cancellationRatio,
    returnRatio: score.returnRatio,
    checkedAt,
  };
}

/** True when Steadfast answered but holds nothing about this number (missing is not treated as zero). */
export function hasNoHistory(s: Extract<SteadfastPart, { state: "ok" }>): boolean {
  return s.ratePct == null && !(s.delivered ?? 0) && !(s.cancelled ?? 0) && !(s.totalReports ?? 0);
}

/** Pure decision from the provider answers and the admin's rules. */
export function decide(
  settings: VerificationSettings,
  parts: { steadfast: SteadfastPart; fraudchecker: FraudCheckerPart },
): { decision: "pass" | "hold"; reasons: string[] } {
  const reasons: string[] = [];
  let hold = false;
  const apply = (rule: "allow" | "hold", why: string) => {
    reasons.push(`${why} ${rule === "hold" ? "(rule: hold for review)" : "(rule: continue)"}`);
    if (rule === "hold") hold = true;
  };
  const s = parts.steadfast;
  if (s.state === "unavailable") apply(settings.onSteadfastUnavailable, `Steadfast check unavailable: ${s.error}`);
  else if (hasNoHistory(s)) apply(settings.onNoHistory, NO_HISTORY_REASON);
  else if (s.ratePct == null) apply(settings.onNoHistory, "Steadfast gave no usable success rate.");
  else if (s.ratePct < settings.minSteadfastRate)
    apply(
      settings.onLowRate,
      `Steadfast success rate ${s.ratePct}% is below the minimum ${settings.minSteadfastRate}%.`,
    );
  const f = parts.fraudchecker;
  if (f.state === "unavailable") apply(settings.onFraudCheckerUnavailable, `FraudChecker unavailable: ${f.error}`);
  return { decision: hold ? "hold" : "pass", reasons };
}
