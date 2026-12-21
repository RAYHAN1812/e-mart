"use server";
import { requirePermission } from "@/lib/auth/session";
import { peekFraudCheck as peekSaved, runFraudCheck as runSaved, type FraudCheckState } from "@/lib/admin/fraudchecker";
import { runExternalSteadfastCheck, runRiskCheck, type ExternalRisk, type RiskResult } from "@/lib/admin/risk-check";

export async function checkRisk(phone: string): Promise<RiskResult | { error: string }> {
  await requirePermission("orders.read");
  return runRiskCheck(String(phone ?? ""));
}

export async function checkExternalSteadfast(phone: string): Promise<ExternalRisk> {
  await requirePermission("orders.read");
  return runExternalSteadfastCheck(String(phone ?? ""));
}

/** The saved FraudChecker answer for the order's phone. Reads our own saved copy only; never calls FraudChecker. */
export async function peekFraudCheck(phone: string): Promise<FraudCheckState> {
  await requirePermission("orders.read");
  return peekSaved(String(phone ?? ""));
}

/** Runs only when an admin clicks. `fresh` is the refresh button; it still obeys the hourly limit. */
export async function checkFraudRisk(phone: string, fresh = false): Promise<FraudCheckState> {
  await requirePermission("orders.read");
  return runSaved(String(phone ?? ""), fresh === true);
}
