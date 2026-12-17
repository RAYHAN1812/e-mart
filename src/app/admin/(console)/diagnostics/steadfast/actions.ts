"use server";
import { requirePermission } from "@/lib/auth/session";

export type DiagState = {
  status?: number;
  body?: string;
  hasApiKey?: boolean;
  hasSecretKey?: boolean;
  environment?: string;
  error?: string;
};

/** Temporary: one read-only GET /get_balance from this server. Returns no secrets and makes no booking. */
export async function runSteadfastDiagnostic(): Promise<DiagState> {
  return probe("GET");
}

/** Temporary: POST /create_order with a deliberately invalid body, so no booking can be made. */
export async function runSteadfastCreateProbe(): Promise<DiagState> {
  return probe("POST");
}

async function probe(method: "GET" | "POST"): Promise<DiagState> {
  await requirePermission("staff.manage");
  const key = process.env.STEADFAST_API_KEY?.trim();
  const secret = process.env.STEADFAST_SECRET_KEY?.trim();
  const out: DiagState = {
    hasApiKey: !!key,
    hasSecretKey: !!secret,
    environment: process.env.VERCEL_ENV ?? "local",
  };
  if (!key || !secret) return { ...out, error: "A key variable is missing on this server." };
  const base = process.env.STEADFAST_BASE_URL || "https://portal.packzy.com/api/v1";
  try {
    const res = await fetch(`${base}${method === "GET" ? "/get_balance" : "/create_order"}`, {
      method,
      body:
        method === "POST"
          ? JSON.stringify({
              invoice: "",
              recipient_name: "",
              recipient_phone: "1",
              recipient_address: "",
              cod_amount: -1,
            })
          : undefined,
      headers: { "Api-Key": key, "Secret-Key": secret, "Content-Type": "application/json", Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
    let text = (await res.text()).slice(0, 500);
    for (const s of [key, secret]) text = text.split(s).join("[hidden]");
    return { ...out, status: res.status, body: text };
  } catch {
    return { ...out, error: "Couldn't reach Steadfast from this server." };
  }
}
