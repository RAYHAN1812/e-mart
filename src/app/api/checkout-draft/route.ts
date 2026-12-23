import { NextResponse, type NextRequest } from "next/server";
import { saveDraft } from "@/lib/checkout/server";
import { noteProblem } from "@/lib/monitor";
import { clientIp, within } from "@/lib/rate-limit";

const MAX_BYTES = 30_000;

/**
 * Saves what a customer typed into an order form as an incomplete order. A plain request, not a server action, because
 * it must still arrive when the page is being closed, and must never make the order button wait. It only takes details
 * in: the answer never contains any.
 */
export async function POST(req: NextRequest) {
  const answer = (status: number) => new NextResponse(null, { status, headers: { "cache-control": "no-store" } });
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return answer(403);
  try {
    const text = await req.text();
    if (text.length > MAX_BYTES) return answer(413);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      return answer(400);
    }
    if (!(await within("draft-ip", await clientIp()))) return answer(429);
    return answer((await saveDraft(body)) ? 204 : 400);
  } catch (e) {
    await noteProblem("order", "Save an incomplete order", e);
    return answer(500);
  }
}
