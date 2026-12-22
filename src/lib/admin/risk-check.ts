import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { noteProblem } from "@/lib/monitor";
import { allow } from "@/lib/rate-limit";
import {
  getSteadfastFraudScore,
  SteadfastError,
  steadfastConfigured,
  type SteadfastFraudScore,
} from "@/lib/couriers/steadfast";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { normalizePhone } from "./phone-history";

export type RiskResult = {
  phone: string;
  /** Per courier: parcels this shop booked for the number, by final outcome. */
  couriers: {
    courier: string;
    total: number;
    delivered: number;
    returned: number;
    cancelled: number;
    failed: number;
    inTransit: number;
  }[];
  orders: { total: number; delivered: number; cancelled: number; returned: number };
  successRate: number | null;
  level: "no_history" | "low" | "medium" | "high";
};

const bucket = (s: string): "delivered" | "returned" | "cancelled" | "failed" | "inTransit" => {
  const v = s.toLowerCase();
  if (v.includes("deliver") && !v.includes("fail") && !v.includes("undeliver")) return "delivered";
  if (v.includes("return") || v.includes("partial")) return "returned";
  if (v.includes("cancel")) return "cancelled";
  if (v.includes("fail") || v.includes("hold") || v.includes("unknown")) return "failed";
  return "inTransit";
};

/**
 * Delivery risk from this shop's own records: every parcel booked with Steadfast or Pathao for the phone number,
 * plus order outcomes. Neither courier offers an official API for network-wide customer history, so none is called.
 */
export async function runRiskCheck(rawPhone: string): Promise<RiskResult | { error: string }> {
  const phone = normalizePhone(rawPhone);
  if (!phone) return { error: "This order has no valid mobile number to check." };
  const db = await createSupabaseServerClient();
  const [ships, ords] = await Promise.all([
    db.from("shipments").select("courier, status, orders!inner(phone)").eq("orders.phone", phone).limit(1000),
    db.from("orders").select("status").eq("phone", phone).limit(1000),
  ]);
  if (ships.error || ords.error) return { error: "The history couldn't be loaded. Try again." };
  const map = new Map<string, RiskResult["couriers"][number]>();
  for (const s of ships.data ?? []) {
    const row = map.get(s.courier as string) ?? {
      courier: s.courier as string,
      total: 0,
      delivered: 0,
      returned: 0,
      cancelled: 0,
      failed: 0,
      inTransit: 0,
    };
    row.total += 1;
    row[bucket(String(s.status))] += 1;
    map.set(s.courier as string, row);
  }
  const couriers = [...map.values()];
  const o = { total: ords.data?.length ?? 0, delivered: 0, cancelled: 0, returned: 0 };
  for (const r of ords.data ?? []) {
    if (r.status === "delivered") o.delivered += 1;
    else if (r.status === "cancelled") o.cancelled += 1;
    else if (r.status === "returned") o.returned += 1;
  }
  const finished = o.delivered + o.cancelled + o.returned;
  const successRate = finished ? Math.round((o.delivered / finished) * 100) : null;
  const bad = o.cancelled + o.returned + couriers.reduce((n, c) => n + c.failed, 0);
  const level: RiskResult["level"] =
    !finished && !couriers.length ? "no_history" : bad === 0 ? "low" : (successRate ?? 0) >= 70 ? "medium" : "high";
  return { phone, couriers, orders: o, successRate, level };
}

export type ExternalRisk =
  | { ok: true; source: string; checkedAt: string; data: SteadfastFraudScore }
  | { ok: false; source: string; error: string };

export const steadfastTag = (phone: string) => `steadfast-fraud:${phone}`;

type CachedSteadfast = { data: SteadfastFraudScore; checkedAt: string } | { error: string };

/**
 * Cached per phone for 6 hours so repeat orders don't spend Steadfast's small lookup quota. A failure is kept for only 30
 * to 60 seconds; when Steadfast itself says "too many", that number isn't tried again for 10 to 15 minutes. Errors are returned as values, because an error thrown out of a cache function loses its message.
 */
async function cachedSteadfast(phone: string): Promise<CachedSteadfast> {
  "use cache";
  cacheTag(steadfastTag(phone));
  const fail = async (error: string, providerLimit = false): Promise<CachedSteadfast> => {
    cacheLife(providerLimit ? { stale: 0, revalidate: 600, expire: 900 } : { stale: 0, revalidate: 30, expire: 60 });
    await noteProblem("fraud_check", "Steadfast customer lookup", error);
    return { error };
  };
  // Runs only on a cache miss, so it counts real Steadfast lookups: at most 30 an hour for the whole shop.
  // Fails closed: if the limit can't be checked, no lookup is made (the quota is small and can't be bought back).
  if (!(await allow("steadfast_fraud", "shop", 30, 3600, true)))
    return fail(
      "Steadfast lookups are paused (hourly limit reached or the limit couldn't be verified). Try again later.",
    );
  try {
    const data = await getSteadfastFraudScore(phone);
    // Fixed 6 hours, then a fresh lookup on demand: no silent background refresh that would spend quota unseen.
    cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 6 * 3600 });
    return { data, checkedAt: new Date().toISOString() };
  } catch (e) {
    return e instanceof SteadfastError
      ? fail(e.message, e.status === 429)
      : fail("Steadfast couldn't be reached. Try again.");
  }
}

const steadfastInflight = new Map<string, Promise<CachedSteadfast>>();

/** Steadfast's cross-merchant record for a phone number, server-side only. Pathao has no such API (see the UI note). */
export async function runExternalSteadfastCheck(rawPhone: string): Promise<ExternalRisk> {
  const source = "Steadfast merchant API (/fraud_check/score)";
  const phone = normalizePhone(rawPhone);
  if (!phone) return { ok: false, source, error: "This order has no valid mobile number to check." };
  if (!steadfastConfigured()) return { ok: false, source, error: "Steadfast keys are not set on the server." };
  try {
    // Two requests for the same phone at the same moment share one lookup.
    let pending = steadfastInflight.get(phone);
    if (!pending) {
      pending = cachedSteadfast(phone).finally(() => steadfastInflight.delete(phone));
      steadfastInflight.set(phone, pending);
    }
    const r = await pending;
    return "error" in r ? { ok: false, source, error: r.error } : { ok: true, source, ...r };
  } catch {
    return { ok: false, source, error: "Steadfast couldn't be reached. Try again." };
  }
}
