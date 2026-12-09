import { NextResponse } from "next/server";
import { applyCourierUpdate } from "@/lib/couriers/book";
import { verifyPathaoWebhook } from "@/lib/couriers/pathao";

// Pathao checks this header on the response when you add the webhook in its panel.
const integrationHeader = () => ({
  "X-Pathao-Merchant-Webhook-Integration-Secret":
    process.env.PATHAO_WEBHOOK_INTEGRATION_SECRET || "f3992ecc-59da-4cbe-a049-a13da2018d51",
});

/** Pathao delivery updates. Use PATHAO_WEBHOOK_SECRET as the webhook secret in the Pathao panel. */
export async function POST(req: Request) {
  if (!verifyPathaoWebhook(req.headers.get("x-pathao-signature"))) {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 });
  }
  const body = (await req.json().catch(() => null)) as {
    event?: string;
    consignment_id?: string;
    order_status?: string;
  } | null;
  const event = body?.event ?? "";
  if (event === "webhook_integration" || !body?.consignment_id) {
    return NextResponse.json({ message: "OK" }, { status: 202, headers: integrationHeader() });
  }
  const status = (body.order_status || event.replace(/^order\./, "")).toLowerCase();
  await applyCourierUpdate("pathao", body.consignment_id, status, body);
  return NextResponse.json({ message: "OK" }, { status: 202, headers: integrationHeader() });
}
