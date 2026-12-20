import { NextResponse } from "next/server";
import { applyCourierUpdate } from "@/lib/couriers/book";
import { verifyPathaoWebhook } from "@/lib/couriers/pathao";

const MAX_BODY_BYTES = 256 * 1024;
const reply = (status: number, message: string, headers?: Record<string, string>) =>
  NextResponse.json({ message }, { status, headers });

const text = (v: unknown) => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "");

/**
 * Pathao webhook.
 * 1. The one-time "webhook_integration" check comes first and carries no event signature. It must answer 202 with
 *    the X-Pathao-Merchant-Webhook-Integration-Secret header set to PATHAO_WEBHOOK_INTEGRATION_SECRET (the value
 *    Pathao shows when the webhook is added). There is no fallback value: if it is unset the check fails with 503.
 * 2. Every other event must carry PATHAO_WEBHOOK_SECRET in X-PATHAO-Signature (a different secret).
 * Retries of the same event are deduplicated in applyCourierUpdate; older events never overwrite newer statuses.
 */
export async function POST(req: Request) {
  const raw = Buffer.from(await req.arrayBuffer());
  if (raw.length === 0 || raw.length > MAX_BODY_BYTES) return reply(400, "Invalid payload");
  let body: Record<string, unknown> | null = null;
  try {
    const parsed = JSON.parse(raw.toString("utf8")) as unknown;
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
  } catch {
    body = null;
  }
  if (!body) return reply(400, "Invalid payload");

  const event = text(body.event).toLowerCase();
  if (event === "webhook_integration") {
    // Trimmed: a pasted UUID often carries a trailing newline or space that would fail Pathao's exact comparison.
    const secret = process.env.PATHAO_WEBHOOK_INTEGRATION_SECRET?.trim();
    if (!secret) {
      console.error("[pathao webhook] PATHAO_WEBHOOK_INTEGRATION_SECRET is not set");
      return reply(503, "Webhook integration secret is not configured");
    }
    return reply(202, "OK", { "X-Pathao-Merchant-Webhook-Integration-Secret": secret });
  }

  if (!verifyPathaoWebhook(req.headers.get("x-pathao-signature"))) return reply(401, "Unauthorized");

  const consignmentId = text(body.consignment_id);
  const status = (text(body.order_status) || event.replace(/^order[._]/, "")).toLowerCase();
  // Valid but not about one of our parcels: acknowledge so Pathao does not retry.
  if (!consignmentId || !status || consignmentId.length > 100 || status.length > 60) return reply(202, "Ignored");

  const when = text(body.updated_at) ? new Date(text(body.updated_at)) : null;
  try {
    await applyCourierUpdate("pathao", consignmentId, status, body, {
      description: text(body.reason) || null,
      occurredAt: when && !Number.isNaN(when.getTime()) ? when.toISOString() : null,
    });
    return reply(202, "OK");
  } catch (err) {
    // Only the consignment and error text are logged, never the secret, signature or body.
    console.error("[pathao webhook] update failed", {
      consignmentId,
      error: err instanceof Error ? err.message : "unknown_error",
    });
    return reply(500, "Temporary error");
  }
}
