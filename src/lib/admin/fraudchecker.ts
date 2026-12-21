import "server-only";
import { cacheLife, cacheTag } from "next/cache";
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
 * visit spends nothing. Errors are thrown, so they are never saved. The body runs only on a cache miss, so the
 * hourly limit counts real FraudChecker lookups: at most 30 an hour for the whole shop, and if the limit can't be
 * checked, no lookup is made.
 */
async function cachedFraudChecker(phone: string): Promise<{ data: FraudCheckerResult; checkedAt: string }> {
  "use cache";
  cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 6 * 3600 });
  cacheTag(fraudCheckerTag(phone));
  if (!(await allow("fraudchecker_lookup", "shop", 30, 3600, true)))
    throw new FraudCheckerError(
      "FraudChecker lookups are paused (hourly limit reached or the limit couldn't be verified). Try again later.",
      429,
    );
  return { data: await lookupFraudChecker(phone), checkedAt: new Date().toISOString() };
}

/** Errors thrown inside a "use cache" function lose their class on the way out, but keep their name and message. */
const isOurError = (e: unknown, name: string): e is Error => e instanceof Error && e.name === name;

const inflight = new Map<string, Promise<{ data: FraudCheckerResult; checkedAt: string }>>();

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
    return { state: "ok", source: SOURCE, ...(await pending) };
  } catch (e) {
    return {
      state: "error",
      source: SOURCE,
      error: isOurError(e, "FraudCheckerError") ? e.message : "FraudChecker couldn't be reached. Try again.",
    };
  }
}
