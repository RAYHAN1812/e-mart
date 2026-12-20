import "server-only";
import { timingSafeEqual } from "node:crypto";
import type { OrderStatus } from "@/lib/order-status";
import { toLocalPhone } from "./steadfast";

/**
 * Pathao Courier merchant API (Aladdin). Credentials live only in server environment variables:
 * PATHAO_CLIENT_ID, PATHAO_CLIENT_SECRET, PATHAO_USERNAME, PATHAO_PASSWORD, PATHAO_STORE_ID,
 * PATHAO_SANDBOX ("true" for the test server) and PATHAO_WEBHOOK_SECRET for delivery updates.
 */
const baseUrl = () =>
  process.env.PATHAO_BASE_URL ||
  (process.env.PATHAO_SANDBOX === "true" ? "https://courier-api-sandbox.pathao.com" : "https://api-hermes.pathao.com");

export class PathaoError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "PathaoError";
  }
}

const required = ["PATHAO_CLIENT_ID", "PATHAO_CLIENT_SECRET", "PATHAO_USERNAME", "PATHAO_PASSWORD", "PATHAO_STORE_ID"];
export const pathaoConfigured = () => required.every((k) => !!process.env[k]);
/** Names (never values) of the required Pathao variables that are not set on the server. */
export const pathaoMissing = () => required.filter((k) => !process.env[k]);

let token: { value: string; expiresAt: number } | null = null;

async function request<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
  if (init.auth !== false) headers.Authorization = `Bearer ${await accessToken()}`;
  let res: Response;
  try {
    res = await fetch(`${baseUrl()}${path}`, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new PathaoError("Couldn't reach Pathao. Try again in a minute.");
  }
  const body = (await res.json().catch(() => null)) as (T & { message?: string; errors?: unknown }) | null;
  if (!res.ok || !body) {
    if (res.status === 401) token = null;
    const detail =
      body?.errors && typeof body.errors === "object"
        ? Object.values(body.errors as Record<string, string[]>)
            .flat()
            .join(" ")
        : body?.message;
    throw new PathaoError(detail || `Pathao returned ${res.status}.`, res.status);
  }
  return body;
}

async function accessToken(): Promise<string> {
  if (token && token.expiresAt > Date.now() + 60_000) return token.value;
  if (!pathaoConfigured()) throw new PathaoError("Pathao credentials are not set on the server.");
  const body = await request<{ access_token?: string; expires_in?: number }>("/aladdin/api/v1/issue-token", {
    method: "POST",
    auth: false,
    body: JSON.stringify({
      client_id: process.env.PATHAO_CLIENT_ID,
      client_secret: process.env.PATHAO_CLIENT_SECRET,
      username: process.env.PATHAO_USERNAME,
      password: process.env.PATHAO_PASSWORD,
      grant_type: "password",
    }),
  });
  if (!body.access_token) throw new PathaoError("Pathao didn't issue a token. Check the credentials.");
  token = { value: body.access_token, expiresAt: Date.now() + (body.expires_in ?? 3600) * 1000 };
  return token.value;
}

export type PathaoOrderInput = {
  invoice: string;
  name: string;
  phone: string;
  address: string;
  codPaisa: number;
  quantity: number;
  weightKg?: number;
  note?: string;
  itemDescription?: string;
};

export function buildPathaoPayload(o: PathaoOrderInput, storeId = Number(process.env.PATHAO_STORE_ID)) {
  if (!Number.isInteger(o.codPaisa) || o.codPaisa < 0) throw new PathaoError("Collect amount must be zero or more.");
  const address = o.address.replace(/\s+/g, " ").trim();
  if (address.length < 10) throw new PathaoError("The delivery address is too short for Pathao.");
  return {
    store_id: storeId,
    merchant_order_id: o.invoice,
    recipient_name: o.name.trim().slice(0, 100),
    recipient_phone: toLocalPhone(o.phone),
    // City, zone and area are left out: Pathao works them out from the address.
    recipient_address: address.slice(0, 220),
    delivery_type: 48, // normal delivery
    item_type: 2, // parcel
    special_instruction: o.note?.slice(0, 250) || undefined,
    item_quantity: Math.max(1, Math.trunc(o.quantity)),
    item_weight: Math.min(10, Math.max(0.5, o.weightKg ?? 0.5)),
    item_description: o.itemDescription?.slice(0, 250) || undefined,
    amount_to_collect: Math.ceil(o.codPaisa / 100),
  };
}

export async function createPathaoOrder(o: PathaoOrderInput) {
  const body = await request<{
    data?: { consignment_id: string; merchant_order_id: string; order_status: string; delivery_fee?: number };
  }>("/aladdin/api/v1/orders", { method: "POST", body: JSON.stringify(buildPathaoPayload(o)) });
  if (!body.data?.consignment_id) throw new PathaoError("Pathao didn't return a consignment.");
  return body.data;
}

export async function pathaoStatus(consignmentId: string) {
  const body = await request<{ data?: { order_status?: string; order_status_slug?: string } }>(
    `/aladdin/api/v1/orders/${encodeURIComponent(consignmentId)}/info`,
  );
  return body.data?.order_status_slug || body.data?.order_status || "unknown";
}

export const pathaoTrackingUrl = (consignmentId: string, phone: string) =>
  `https://merchant.pathao.com/tracking?consignment_id=${encodeURIComponent(consignmentId)}&phone=${encodeURIComponent(phone)}`;

const normalise = (s: string) =>
  s
    .toLowerCase()
    .replace(/^order\./, "")
    .replace(/[\s_]+/g, "-");

/** Where a Pathao status or webhook event should move our order. */
export function orderStatusForPathao(status: string): OrderStatus | null {
  switch (normalise(status)) {
    case "delivered":
    case "partial-delivery":
    case "partial-delivered":
      return "delivered";
    case "returned":
    case "return":
      return "returned";
    default:
      return null;
  }
}

/** Pathao sends the webhook secret you set in its panel in the X-PATHAO-Signature header. */
export function verifyPathaoWebhook(signature: string | null): boolean {
  const expected = process.env.PATHAO_WEBHOOK_SECRET;
  if (!expected || !signature) return false;
  const got = Buffer.from(signature.trim());
  const want = Buffer.from(expected);
  return got.length === want.length && timingSafeEqual(got, want);
}
