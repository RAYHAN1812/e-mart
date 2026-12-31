import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { isBot } from "@/lib/analytics";
import { getReceipt } from "@/lib/checkout/receipt";
import { within, clientIp } from "@/lib/rate-limit";
import { metaPayload, metaServerSetup, sendToMeta } from "@/lib/tracking/meta-server";
import { saleEventId } from "@/lib/tracking/data-layer";

const cookieId = z
  .string()
  .regex(/^fb\.\d\.\d{10,16}\.[A-Za-z0-9_.-]{5,400}$/)
  .optional()
  .catch(undefined);
const visit = {
  id: z.string().regex(/^[A-Za-z0-9_-]{4,80}$/),
  path: z.string().regex(/^\/[^?#\s]{0,300}$/),
  fbp: cookieId,
  fbc: cookieId,
};
const body = z.discriminatedUnion("event", [
  z.object({ event: z.literal("purchase"), token: z.string().regex(/^[0-9a-f]{32}$/), ...visit }),
  z.object({
    event: z.enum(["view_item", "add_to_cart", "begin_checkout"]),
    items: z
      .array(z.object({ item_id: z.string().max(64), quantity: z.number().int().min(1).max(999) }))
      .min(1)
      .max(50),
    ...visit,
  }),
]);

/**
 * The server's half of Meta tracking. The browser calls it only with consent, which is granted by default. A purchase is
 * looked up in the database with the order's own secret, so nobody can report a sale that did not happen or an amount
 * of their own. Every problem is answered with 204: tracking never disturbs a shopper.
 */
export async function POST(req: NextRequest) {
  const done = new NextResponse(null, { status: 204 });
  if (!metaServerSetup()) return done;
  const ua = req.headers.get("user-agent") ?? "";
  if (!ua || isBot(ua) || req.headers.get("dnt") === "1" || req.headers.get("sec-gpc") === "1") return done;
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return done;
  const parsed = body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return done;
  const e = parsed.data;
  if (!e.fbp && !e.fbc) return done;
  const ip = await clientIp();
  if (ip && !(await within("meta-ip", ip))) return done;
  const seen = {
    eventId: e.event === "purchase" ? saleEventId(e.id) : e.id,
    url: `${req.nextUrl.origin}${e.path}`,
    userAgent: ua.slice(0, 500),
    fbp: e.fbp,
    fbc: e.fbc,
  };
  // After the answer, so the visitor's phone never waits for Meta.
  after(async () => {
    if (e.event !== "purchase") {
      await sendToMeta(metaPayload(e.event, seen, e.items, null, Date.now()));
      return;
    }
    const sale = (await getReceipt(e.id, e.token).catch(() => null))?.receipt.purchase;
    // null: cancelled, unpaid online or older than a day, which is not a sale that just happened.
    if (sale)
      await sendToMeta(
        metaPayload("purchase", seen, sale.items, { value: sale.value, orderId: sale.transactionId }, Date.now()),
      );
  });
  return done;
}
