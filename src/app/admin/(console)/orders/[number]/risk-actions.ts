"use server";
import { requirePermission } from "@/lib/auth/session";
import { runExternalSteadfastCheck, runRiskCheck, type ExternalRisk, type RiskResult } from "@/lib/admin/risk-check";

export async function checkRisk(phone: string): Promise<RiskResult | { error: string }> {
  await requirePermission("orders.read");
  return runRiskCheck(String(phone ?? ""));
}

export async function checkExternalSteadfast(phone: string): Promise<ExternalRisk> {
  await requirePermission("orders.read");
  return runExternalSteadfastCheck(String(phone ?? ""));
}
