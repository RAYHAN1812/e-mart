import { NextResponse } from "next/server";
import { applyCourierUpdate, recordCourierNote } from "@/lib/couriers/book";
import {
  cleanIdempotencyKey,
  parseSteadfastWebhookPayload,
  verifySteadfastSignature,
  verifySteadfastWebhook,
} from "@/lib/couriers/steadfast";

const MAX_BODY_BYTES = 256 * 1024;
/** Events whose payload is documented and handled. Everything else is acknowledged and left alone. */
const HANDLED_EVENTS = new Set(["delivery_status", "tracking_update"]);

const reply = (status: number, body: Record<string, string>) => NextResponse.json(body, { status });

/**
 * Steadfast events. Needs Authorization: Bearer <STEADFAST_WEBHOOK_TOKEN> and X-Signature, the hex
 * HMAC-SHA256 of the raw body keyed with the same token. Steadfast retries 5xx and does not retry 4xx,
 * so only authentication and payload problems answer 4xx; a failed database write answers 500.
 */
export async function POST(req: Request) {
  if (!verifySteadfastWebhook(req.headers.get("authorization"))) {
    return reply(401, { status: "error", message: "Unauthorized" });
  }
  const raw = Buffer.from(await req.arrayBuffer());
  if (!verifySteadfastSignature(raw, req.headers.get("x-signature"))) {
    return reply(401, { status: "error", message: "Invalid signature" });
  }
  if (raw.length === 0 || raw.length > MAX_BODY_BYTES)
    return reply(400, { status: "error", message: "Invalid payload" });

  let body: unknown;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return reply(400, { status: "error", message: "Invalid payload" });
  }

  const event =
    typeof (body as { notification_type?: unknown } | null)?.notification_type === "string"
      ? (body as { notification_type: string }).notification_type.trim().toLowerCase()
      : "";
  // Other documented events have no example payload yet, so they are acknowledged without touching shipments.
  if (event && !HANDLED_EVENTS.has(event)) return reply(200, { status: "success", message: "Ignored" });

  const parsed = parseSteadfastWebhookPayload(body);
  if (!parsed.ok) return reply(400, { status: "error", message: parsed.error });

  const idempotencyKey = cleanIdempotencyKey(req.headers.get("idempotency-key"));
  try {
    if (!parsed.status) {
      const noted = await recordCourierNote("steadfast", parsed.consignmentId, body, {
        description: parsed.description,
        occurredAt: parsed.occurredAt,
        idempotencyKey,
      });
      return reply(200, { status: "success", message: noted.found ? "Noted" : "Unknown consignment" });
    }
    const result = await applyCourierUpdate("steadfast", parsed.consignmentId, parsed.status, body, {
      description: parsed.description,
      occurredAt: parsed.occurredAt,
      idempotencyKey,
    });
    const message = !result.found ? "Unknown consignment" : result.applied ? "Updated" : "Ignored";
    return reply(200, { status: "success", message });
  } catch (err) {
    // Only the consignment and the error text are logged: never the token, signature or body.
    console.error("[steadfast webhook] update failed", {
      consignmentId: parsed.consignmentId,
      error: err instanceof Error ? err.message : "unknown_error",
    });
    return reply(500, { status: "error", message: "Temporary error" });
  }
}
