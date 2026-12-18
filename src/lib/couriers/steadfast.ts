import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { OrderStatus } from "@/lib/order-status";

/**
 * Steadfast (Packzy) merchant API. Keys live only in server environment variables:
 * STEADFAST_API_KEY, STEADFAST_SECRET_KEY and, for delivery updates, STEADFAST_WEBHOOK_TOKEN.
 */
const BASE_URL = process.env.STEADFAST_BASE_URL || "https://portal.packzy.com/api/v1";

export class SteadfastError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "SteadfastError";
  }
}

export function steadfastConfigured() {
  return !!process.env.STEADFAST_API_KEY?.trim() && !!process.env.STEADFAST_SECRET_KEY?.trim();
}

function headers() {
  // Pasted keys often carry a trailing space or line break, which Steadfast answers with 401.
  const apiKey = process.env.STEADFAST_API_KEY?.trim();
  const secret = process.env.STEADFAST_SECRET_KEY?.trim();
  if (!apiKey || !secret) throw new SteadfastError("Steadfast keys are not set on the server.");
  return { "Api-Key": apiKey, "Secret-Key": secret, "Content-Type": "application/json", Accept: "application/json" };
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      ...init,
      headers: headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    if (e instanceof SteadfastError) throw e;
    // Status 0 marks "no answer": the booking may or may not have reached Steadfast.
    throw new SteadfastError("Couldn't reach Steadfast. Try again in a minute.", 0);
  }
  const body = (await res.json().catch(() => null)) as
    (T & { status?: number; message?: string; errors?: unknown }) | null;
  if (!res.ok || !body || (typeof body.status === "number" && body.status >= 400)) {
    const fieldErrors =
      body?.errors && typeof body.errors === "object"
        ? Object.values(body.errors as Record<string, string[]>)
            .flat()
            .join(" ")
        : "";
    const text = (fieldErrors || body?.message || "").toString().trim();
    // The code Steadfast puts in the body can be worse than the HTTP status (HTTP 200 with a 4xx body).
    const code = typeof body?.status === "number" && body.status >= 400 ? body.status : res.status;
    throw new SteadfastError(
      text
        ? `Steadfast: ${text}${code === 401 ? " (HTTP 401)" : ""}${
            code === 401 && /not active/i.test(text)
              ? ". Steadfast says the merchant account isn't active for booking. Ask Steadfast to activate it."
              : ""
          }`
        : code === 401
          ? "Steadfast rejected the API key or secret key set on the server (HTTP 401)."
          : `Steadfast returned ${code}.`,
      code,
    );
  }
  return body;
}

/** Steadfast wants an 11 digit local number, 01XXXXXXXXX. */
export function toLocalPhone(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const local = digits.startsWith("880") ? digits.slice(2) : digits;
  if (!/^01[3-9]\d{8}$/.test(local))
    throw new SteadfastError("The customer's phone number isn't a valid Bangladeshi mobile number.");
  return local;
}

export type SteadfastOrderInput = {
  invoice: string;
  name: string;
  phone: string;
  address: string;
  /** Amount for the rider to collect, in paisa. */
  codPaisa: number;
  note?: string;
  itemDescription?: string;
};

export function buildCreatePayload(o: SteadfastOrderInput) {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(o.invoice)) throw new SteadfastError("Invoice must use letters, numbers, - or _.");
  if (!Number.isInteger(o.codPaisa) || o.codPaisa < 0) throw new SteadfastError("Collect amount must be zero or more.");
  return {
    invoice: o.invoice,
    recipient_name: o.name.trim().slice(0, 100),
    recipient_phone: toLocalPhone(o.phone),
    recipient_address: o.address.replace(/\s+/g, " ").trim().slice(0, 250),
    // Steadfast takes whole taka.
    cod_amount: Math.ceil(o.codPaisa / 100),
    note: o.note?.slice(0, 250) || undefined,
    item_description: o.itemDescription?.slice(0, 250) || undefined,
    delivery_type: 0,
  };
}

export type SteadfastConsignment = {
  consignment_id: number | string;
  invoice: string;
  tracking_code: string;
  status: string;
  cod_amount: number;
};

export async function createSteadfastOrder(o: SteadfastOrderInput) {
  const body = await call<{ consignment?: SteadfastConsignment }>("/create_order", {
    method: "POST",
    body: JSON.stringify(buildCreatePayload(o)),
  });
  if (!body.consignment?.consignment_id) throw new SteadfastError("Steadfast didn't return a consignment.");
  return body.consignment;
}

export async function steadfastStatus(consignmentId: string) {
  const body = await call<{ delivery_status?: string }>(`/status_by_cid/${encodeURIComponent(consignmentId)}`);
  return body.delivery_status ?? "unknown";
}

export async function steadfastBalance() {
  const body = await call<{ current_balance?: number }>("/get_balance");
  return body.current_balance ?? 0;
}

export const steadfastTrackingUrl = (code: string) => `https://steadfast.com.bd/t/${encodeURIComponent(code)}`;

/** Where a Steadfast delivery status should move our order. Anything unclear leaves the order alone. */
export function orderStatusForSteadfast(status: string): OrderStatus | null {
  switch (status) {
    case "delivered":
    case "partial_delivered":
      return "delivered";
    case "cancelled":
      return "returned";
    default:
      return null;
  }
}

export const steadfastStatusLabel: Record<string, string> = {
  in_review: "Verifying",
  pending: "Awaiting pickup/delivery",
  hold: "On hold",
  delivered: "Delivered",
  partial_delivered: "Partially delivered",
  cancelled: "Cancelled",
  delivered_approval_pending: "Delivery awaiting approval",
  partial_delivered_approval_pending: "Partial delivery awaiting approval",
  cancelled_approval_pending: "Cancellation awaiting approval",
  unknown_approval_pending: "Awaiting approval",
  unknown: "Unknown",
};

/** Checks the Bearer token Steadfast sends with delivery updates, in constant time. */
export function verifySteadfastWebhook(authorization: string | null): boolean {
  const expected = process.env.STEADFAST_WEBHOOK_TOKEN;
  if (!expected || !authorization?.startsWith("Bearer ")) return false;
  const got = Buffer.from(authorization.slice(7).trim());
  const want = Buffer.from(expected);
  return got.length === want.length && timingSafeEqual(got, want);
}
