import "server-only";
import { cacheLife, cacheTag } from "next/cache";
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

/** Cached per phone for a few hours so repeat clicks don't spend Steadfast's small lookup quota. Errors aren't cached. */
async function cachedSteadfast(phone: string): Promise<{ data: SteadfastFraudScore; checkedAt: string }> {
  "use cache";
  // Fixed 6 hours, then a fresh lookup on demand: no silent background refresh that would spend quota unseen.
  cacheLife({ stale: 300, revalidate: 6 * 3600, expire: 6 * 3600 });
  cacheTag(steadfastTag(phone));
  // Runs only on a cache miss, so it counts real Steadfast lookups: at most 30 an hour for the whole shop.
  // Fails closed: if the limit can't be checked, no lookup is made (the quota is small and can't be bought back).
  if (!(await allow("steadfast_fraud", "shop", 30, 3600, true)))
    throw new SteadfastError(
      "Steadfast lookups are paused (hourly limit reached or the limit couldn't be verified). Try again later.",
      429,
    );
  return { data: await getSteadfastFraudScore(phone), checkedAt: new Date().toISOString() };
}

const steadfastInflight = new Map<string, Promise<{ data: SteadfastFraudScore; checkedAt: string }>>();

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
    return { ok: true, source, ...r };
  } catch (e) {
    return {
      ok: false,
      source,
      // Errors from the "use cache" function above keep their name and message but not their class.
      error:
        e instanceof Error && e.name === "SteadfastError" ? e.message : "Steadfast couldn't be reached. Try again.",
    };
  }
}
