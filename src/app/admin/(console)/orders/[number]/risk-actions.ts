"use server";
import { updateTag } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { normalizePhone } from "@/lib/admin/phone-history";
import {
  runExternalSteadfastCheck,
  steadfastTag,
  runRiskCheck,
  type ExternalRisk,
  type RiskResult,
} from "@/lib/admin/risk-check";

export async function checkRisk(phone: string): Promise<RiskResult | { error: string }> {
  await requirePermission("orders.read");
  return runRiskCheck(String(phone ?? ""));
}

export async function checkExternalSteadfast(phone: string): Promise<ExternalRisk> {
  await requirePermission("orders.read");
  return runExternalSteadfastCheck(String(phone ?? ""));
}

/** Manual refresh: drops the saved answer for this number, then asks Steadfast again (spends one lookup). */
export async function refreshExternalSteadfast(phone: string): Promise<ExternalRisk> {
  await requirePermission("orders.read");
  const p = normalizePhone(String(phone ?? ""));
  if (p) updateTag(steadfastTag(p));
  return runExternalSteadfastCheck(String(phone ?? ""));
}
