"use server";
import { requirePermission } from "@/lib/auth/session";
import { runFraudCheck as runSaved, type FraudCheckState } from "@/lib/admin/fraudchecker";
import { runExternalSteadfastCheck, runRiskCheck, type ExternalRisk, type RiskResult } from "@/lib/admin/risk-check";

export async function checkRisk(phone: string): Promise<RiskResult | { error: string }> {
  await requirePermission("orders.read");
  return runRiskCheck(String(phone ?? ""));
}

export async function checkExternalSteadfast(phone: string): Promise<ExternalRisk> {
  await requirePermission("orders.read");
  return runExternalSteadfastCheck(String(phone ?? ""));
}

/** Loads on its own when the order opens. Reuses the saved 6-hour answer; a miss is one limited lookup. */
export async function checkFraudRisk(phone: string): Promise<FraudCheckState> {
  await requirePermission("orders.read");
  return runSaved(String(phone ?? ""));
}
