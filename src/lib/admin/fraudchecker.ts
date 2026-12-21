import "server-only";
import { allow } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { FraudCheckerError, lookupFraudChecker } from "@/lib/fraudchecker/client";
import type { FraudCheckerResult } from "@/lib/fraudchecker/parse";
import { normalizePhone } from "./phone-history";

const PROVIDER = "fraudchecker";
export const FRAUDCHECKER_CACHE_MS = 6 * 3600 * 1000;
const SOURCE = "FraudChecker.link";

export type FraudCheckState =
  | { state: "none" }
  | { state: "ok"; source: string; data: FraudCheckerResult; checkedAt: string; fromCache: boolean }
  | { state: "error"; source: string; error: string };

const fail = (error: string): FraudCheckState => ({ state: "error", source: SOURCE, error });

async function readSaved(phone: string): Promise<{ data: FraudCheckerResult; checkedAt: string } | null> {
  try {
    const { data } = await createSupabaseAdminClient()
      .from("external_lookup_cache")
      .select("payload, fetched_at")
      .eq("provider", PROVIDER)
      .eq("phone", phone)
      .maybeSingle();
    if (!data) return null;
    const at = new Date(data.fetched_at as string).getTime();
    if (!Number.isFinite(at) || Date.now() - at > FRAUDCHECKER_CACHE_MS) return null;
    return { data: data.payload as FraudCheckerResult, checkedAt: new Date(at).toISOString() };
  } catch {
    return null;
  }
}

async function save(phone: string, payload: FraudCheckerResult, at: string) {
  try {
    const db = createSupabaseAdminClient();
    await db
      .from("external_lookup_cache")
      .upsert({ provider: PROVIDER, phone, payload, fetched_at: at }, { onConflict: "provider,phone" });
    // Housekeeping: nobody reads answers older than a day, so they don't pile up.
    await db
      .from("external_lookup_cache")
      .delete()
      .eq("provider", PROVIDER)
      .lt("fetched_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
  } catch {
    // A failed save only means the next visit asks again.
  }
}

/** The saved answer for this phone, if any and still fresh. Never calls FraudChecker. */
export async function peekFraudCheck(rawPhone: string): Promise<FraudCheckState> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { state: "none" };
  const hit = await readSaved(phone);
  return hit ? { state: "ok", source: SOURCE, fromCache: true, ...hit } : { state: "none" };
}

const inflight = new Map<string, Promise<FraudCheckState>>();

/**
 * Runs when an admin clicks. Without `fresh`, a saved answer under 6 hours old is returned and nothing is spent.
 * Otherwise one lookup is made, counted against 30 an hour for the whole shop (refusing if that can't be checked).
 * The same phone is never looked up twice at once.
 */
export function runFraudCheck(rawPhone: string, fresh = false): Promise<FraudCheckState> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return Promise.resolve(fail("This order has no valid mobile number to check."));
  const running = inflight.get(phone);
  if (running) return running;
  const p = (async (): Promise<FraudCheckState> => {
    if (!fresh) {
      const hit = await readSaved(phone);
      if (hit) return { state: "ok", source: SOURCE, fromCache: true, ...hit };
    }
    if (!(await allow("fraudchecker_lookup", "shop", 30, 3600, true)))
      return fail(
        "FraudChecker lookups are paused (hourly limit reached or the limit couldn't be verified). Try again later.",
      );
    try {
      const data = await lookupFraudChecker(phone);
      const checkedAt = new Date().toISOString();
      await save(phone, data, checkedAt);
      return { state: "ok", source: SOURCE, fromCache: false, data, checkedAt };
    } catch (e) {
      return fail(e instanceof FraudCheckerError ? e.message : "FraudChecker couldn't be reached. Try again.");
    }
  })().finally(() => inflight.delete(phone));
  inflight.set(phone, p);
  return p;
}
