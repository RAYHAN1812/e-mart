import type { FraudCheckState } from "@/lib/admin/fraudchecker";
import type { ExternalRisk, RiskResult } from "@/lib/admin/risk-check";
import type { RiskQuestion } from "@/app/admin/risk/route";

/**
 * The delivery-risk lookups of the order page. They are plain requests, not server actions: Next.js runs server actions
 * one after another, so a courier that takes seconds to answer would also hold up "Confirm order" and "Add note".
 */
async function ask<T>(check: RiskQuestion["check"], phone: string, failed: T): Promise<T> {
  try {
    const res = await fetch("/admin/risk", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ check, phone } satisfies RiskQuestion),
    });
    return res.ok ? ((await res.json()) as T) : failed;
  } catch {
    return failed;
  }
}

const error = "This check could not load. Reload the page to try again.";

export const checkRisk = (phone: string) => ask<RiskResult | { error: string }>("own", phone, { error });
export const checkExternalSteadfast = (phone: string) =>
  ask<ExternalRisk>("steadfast", phone, { ok: false, source: "Steadfast merchant API", error });
/** Loads on its own when the order opens. Reuses the saved 6-hour answer; a miss is one limited lookup. */
export const checkFraudRisk = (phone: string) =>
  ask<FraudCheckState>("fraudchecker", phone, { state: "error", source: "FraudChecker.link", error });
