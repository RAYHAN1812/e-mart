import { NextResponse } from "next/server";
import { applyCourierUpdate } from "@/lib/couriers/book";
import { parseSteadfastWebhookPayload, verifySteadfastWebhook } from "@/lib/couriers/steadfast";

/** Steadfast delivery updates. Set this URL and STEADFAST_WEBHOOK_TOKEN as the Bearer token in the Steadfast panel. */
export async function POST(req: Request) {
  if (!verifySteadfastWebhook(req.headers.get("authorization"))) {
    return NextResponse.json({ status: "error", message: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json().catch(() => null);
  const parsed = parseSteadfastWebhookPayload(body);
  if (!parsed.ok) {
    return NextResponse.json({ status: "error", message: parsed.error }, { status: 400 });
  }
  // Tracking messages carry no status change; acknowledge them safely.
  if (!parsed.status) {
    return NextResponse.json({ status: "success", message: "Noted" }, { status: 200 });
  }

  try {
    const result = await applyCourierUpdate("steadfast", parsed.consignmentId, parsed.status, body, {
      description: parsed.description,
      occurredAt: parsed.occurredAt,
    });
    const message = !result.found ? "Unknown consignment" : result.applied ? "Updated" : "Ignored";
    return NextResponse.json({ status: "success", message }, { status: 200 });
  } catch (err) {
    console.error("[steadfast webhook] failed to apply update", {
      consignmentId: parsed.consignmentId,
      status: parsed.status,
      error: err instanceof Error ? err.message : "unknown_error",
    });
    return NextResponse.json({ status: "error", message: "Temporary error" }, { status: 500 });
  }
}
