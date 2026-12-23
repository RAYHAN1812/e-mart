import "server-only";
import { runExternalSteadfastCheck } from "@/lib/admin/risk-check";
import { runFraudCheck } from "@/lib/admin/fraudchecker";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";
import { decide, steadfastPart, type FraudCheckerPart, type SteadfastPart, type Verification } from "./verification";
import { parseVerificationSettings, VERIFICATION_KEY, type VerificationSettings } from "./verification-settings";

/** The rules, read straight from the database so a change applies to the very next checkout. */
export async function getVerificationSettings(): Promise<VerificationSettings> {
  if (!serverEnv.SUPABASE_SECRET_KEY) return parseVerificationSettings(null);
  const { data } = await createSupabaseAdminClient()
    .from("settings")
    .select("value")
    .eq("key", VERIFICATION_KEY)
    .maybeSingle();
  return parseVerificationSettings(data?.value);
}

function withTimeout<T>(p: Promise<T>, ms: number, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<T>((res) => {
    timer = setTimeout(() => res(fallback), ms);
  });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

async function steadfast(phone: string, ms: number): Promise<SteadfastPart> {
  const r = await withTimeout(runExternalSteadfastCheck(phone), ms, {
    ok: false as const,
    source: "",
    error: "Steadfast took too long to answer.",
  });
  return r.ok ? steadfastPart(r.data, r.checkedAt) : { state: "unavailable", error: r.error };
}

async function fraudChecker(phone: string, enabled: boolean, ms: number): Promise<FraudCheckerPart> {
  if (!enabled) return { state: "disabled" };
  const r = await withTimeout(runFraudCheck(phone), ms, {
    state: "error" as const,
    source: "",
    error: "FraudChecker took too long to answer.",
  });
  return r.state === "ok"
    ? { state: "ok", data: r.data, checkedAt: r.checkedAt }
    : { state: "unavailable", error: r.error };
}

/**
 * Looks the phone number up with each provider independently (a failing provider never stops the other) and applies the
 * admin's rules. Provider answers are cached and rate limited inside the two lookups, so repeat checkouts are cheap.
 */
export async function verifyCustomer(phone: string, settings: VerificationSettings): Promise<Verification> {
  const ms = settings.timeoutSeconds * 1000;
  const [sf, fc] = await Promise.all([steadfast(phone, ms), fraudChecker(phone, settings.fraudCheckerEnabled, ms)]);
  const { decision, reasons } = decide(settings, { steadfast: sf, fraudchecker: fc });
  return {
    version: 1,
    verifiedAt: new Date().toISOString(),
    phone,
    rules: {
      minSteadfastRate: settings.minSteadfastRate,
      onLowRate: settings.onLowRate,
      onNoHistory: settings.onNoHistory,
      onSteadfastUnavailable: settings.onSteadfastUnavailable,
      onFraudCheckerUnavailable: settings.onFraudCheckerUnavailable,
    },
    steadfast: sf,
    fraudchecker: fc,
    pathao: { state: "not_supported" },
    decision,
    reasons,
  };
}
