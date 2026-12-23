import { NextResponse } from "next/server";
import { z } from "zod";
import { runFraudCheck } from "@/lib/admin/fraudchecker";
import { runExternalSteadfastCheck, runRiskCheck } from "@/lib/admin/risk-check";
import { can, RISK_PERMISSION } from "@/lib/auth/permissions";
import { getStaffContext } from "@/lib/auth/session";

const question = z.object({ check: z.enum(["own", "steadfast", "fraudchecker"]), phone: z.string().max(20) });
export type RiskQuestion = z.infer<typeof question>;

const lookups = { own: runRiskCheck, steadfast: runExternalSteadfastCheck, fraudchecker: runFraudCheck };

/** Delivery-risk lookups for the order page. The phone number is in the body, so it never lands in request logs. */
export async function POST(req: Request) {
  if (!can(await getStaffContext(), RISK_PERMISSION)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const parsed = question.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  const { check, phone } = parsed.data;
  return NextResponse.json(await lookups[check](phone), { headers: { "cache-control": "private, no-store" } });
}
