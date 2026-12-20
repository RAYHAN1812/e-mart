"use server";
import { requirePermission } from "@/lib/auth/session";
import { runRiskCheck, type RiskResult } from "@/lib/admin/risk-check";

export async function checkRisk(phone: string): Promise<RiskResult | { error: string }> {
  await requirePermission("orders.read");
  return runRiskCheck(String(phone ?? ""));
}
