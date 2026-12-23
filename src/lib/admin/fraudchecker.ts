import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { noteProblem } from "@/lib/monitor";
import { allow } from "@/lib/rate-limit";
import { FraudCheckerError, lookupFraudChecker } from "@/lib/fraudchecker/client";
import type { FraudCheckerResult } from "@/lib/fraudchecker/parse";
import { normalizePhone } from "./phone-history";

const SOURCE = "FraudChecker.link";

export type FraudCheckState =
  | { state: "ok"; source: string; data: FraudCheckerResult; checkedAt: string }
  | { state: "error"; source: string; error: string };

export const fraudCheckerTag = (phone: string) => `fraudchecker:${phone}`;

/**
 * Saved per normalised phone for 6 hours, so every order from the same customer shares one lookup and a repeat
 * visit spends nothing. A failure is kept for only 30 to 60 seconds, so a bad moment never sticks for hours. The body runs only on a cache miss, so the
 * hourly limit counts real FraudChecker lookups: at most 30 an hour for the whole shop, and if the limit can't be
 * checked, no lookup is made.
 */
type Cached = { data: FraudCheckerResult; checkedAt: string } | { error: string };

async function cachedFraudChecker(phone: string): Promise<Cached> {
  "use cache";
  cacheTag(fraudCheckerTag(phone));
  // Errors are returned as values: an error thrown out of a cache function loses its class, so its message was lost.
  // Only one cacheLife call runs: the full 6 hours for an answer, a short pause for a failure.
  const fail = async (error: string, providerLimit = false): Promise<Cached> => {
    // The provider said "too many": stay quiet for 10 minutes so opening orders doesn't keep knocking (and spending our count).
    cacheLife(providerLimit ? { stale: 0, revalidate: 600, expire: 900 } : { stale: 0, revalidate: 30, expire: 60 });
    await noteProblem("fraud_check", "FraudChecker lookup", error);
    return { error };
  };
  if (!(await allow("fraudchecker_lookup", "shop", 30, 3600, true)))
    return fail(
      "FraudChecker lookups are paused (hourly limit reached or the limit couldn't be verified). Try again later.",
    );
  try {
    const data = await lookupFraudChecker(phone);
    cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 6 * 3600 });
    return { data, checkedAt: new Date().toISOString() };
  } catch (e) {
    return e instanceof FraudCheckerError
      ? fail(e.message, e.status === 429)
      : fail("FraudChecker couldn't be reached. Try again.");
  }
}

const inflight = new Map<string, Promise<Cached>>();

/** The order page's lookup. Two requests for the same phone at the same moment share one. */
export async function runFraudCheck(rawPhone: string): Promise<FraudCheckState> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { state: "error", source: SOURCE, error: "This order has no valid mobile number to check." };
  try {
    let pending = inflight.get(phone);
    if (!pending) {
      pending = cachedFraudChecker(phone).finally(() => inflight.delete(phone));
      inflight.set(phone, pending);
    }
    const r = await pending;
    return "error" in r ? { state: "error", source: SOURCE, error: r.error } : { state: "ok", source: SOURCE, ...r };
  } catch {
    return {
      state: "error",
      source: SOURCE,
      error: "FraudChecker couldn't be reached. Try again.",
    };
  }
}
