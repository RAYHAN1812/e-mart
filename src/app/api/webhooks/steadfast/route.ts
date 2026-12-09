import { NextResponse } from "next/server";
import { applyCourierUpdate } from "@/lib/couriers/book";
import { verifySteadfastWebhook } from "@/lib/couriers/steadfast";

/** Steadfast delivery updates. Set this URL and STEADFAST_WEBHOOK_TOKEN as the Bearer token in the Steadfast panel. */
export async function POST(req: Request) {
  if (!verifySteadfastWebhook(req.headers.get("authorization"))) {
    return NextResponse.json({ status: "error", message: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as {
    notification_type?: string;
    consignment_id?: number | string;
    status?: string;
    delivery_status?: string;
  } | null;
  const consignmentId = body?.consignment_id != null ? String(body.consignment_id) : "";
  const status = (body?.status || body?.delivery_status || "").toLowerCase();
  if (!consignmentId) return NextResponse.json({ status: "error", message: "Missing consignment_id" }, { status: 400 });
  // Tracking messages carry no status change; acknowledge them.
  if (!status) return NextResponse.json({ status: "success", message: "Noted" });

  const result = await applyCourierUpdate("steadfast", consignmentId, status, body);
  return NextResponse.json(
    { status: "success", message: result.found ? "Updated" : "Unknown consignment" },
    { status: 200 },
  );
}
