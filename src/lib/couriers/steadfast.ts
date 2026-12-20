import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import type { OrderStatus } from "@/lib/order-status";

/**
 * Steadfast (Packzy) merchant API. Keys live only in server environment variables:
 * STEADFAST_API_KEY, STEADFAST_SECRET_KEY and, for delivery updates, STEADFAST_WEBHOOK_TOKEN.
 */
const DEFAULT_BASE_URL = "https://portal.packzy.com/api/v1";

function getBaseUrl() {
  const configured = process.env.STEADFAST_BASE_URL?.trim();
  return (configured || DEFAULT_BASE_URL).replace(/\/+$/, "");
}

export class SteadfastError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    readonly attemptsLeft?: number,
    readonly endpoint?: string,
  ) {
    super(message);
    this.name = "SteadfastError";
  }
}

export type SteadfastKeyIssue =
  | "leading_or_trailing_whitespace"
  | "wrapped_in_quotes"
  | "escaped_newline"
  | "internal_whitespace"
  | "non_ascii_or_invisible"
  | "starts_with_label";

export type SteadfastDiagnostics = {
  apiKeySet: boolean;
  secretKeySet: boolean;
  webhookTokenSet: boolean;
  apiKeyLength: number;
  secretKeyLength: number;
  apiKeyRawLength: number;
  secretKeyRawLength: number;
  apiKeyRawDiffersFromTrimmed: boolean;
  secretKeyRawDiffersFromTrimmed: boolean;
  apiKeyFingerprint: string | null;
  secretKeyFingerprint: string | null;
  keysIdentical: boolean;
  apiKeyIssues: SteadfastKeyIssue[];
  secretKeyIssues: SteadfastKeyIssue[];
  baseUrl: string;
  customBaseUrl: boolean;
};

/** One-way 12-hex SHA-256 fingerprint of a UTF-8 string for comparing local vs prod values without exposing secrets. */
export function credentialFingerprint(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex").slice(0, 12).toUpperCase();
}

function inspectKey(raw: string | undefined): {
  set: boolean;
  length: number;
  rawLength: number;
  rawDiffersFromTrimmed: boolean;
  fingerprint: string | null;
  issues: SteadfastKeyIssue[];
} {
  if (!raw) return { set: false, length: 0, rawLength: 0, rawDiffersFromTrimmed: false, fingerprint: null, issues: [] };
  const trimmed = raw.trim();
  if (!trimmed)
    return {
      set: false,
      length: 0,
      rawLength: raw.length,
      rawDiffersFromTrimmed: true,
      fingerprint: null,
      issues: ["leading_or_trailing_whitespace"],
    };
  const issues: SteadfastKeyIssue[] = [];
  if (raw !== trimmed) issues.push("leading_or_trailing_whitespace");
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'")))
  )
    issues.push("wrapped_in_quotes");
  if (/\\[rnt]/.test(trimmed)) issues.push("escaped_newline");
  if (/\s/.test(trimmed)) issues.push("internal_whitespace");
  if (/[^\x20-\x7E]/.test(trimmed)) issues.push("non_ascii_or_invisible");
  if (/^(api[-_ ]?key|secret[-_ ]?key|bearer)\s*[:=]/i.test(trimmed)) issues.push("starts_with_label");
  return {
    set: true,
    length: trimmed.length,
    rawLength: raw.length,
    rawDiffersFromTrimmed: raw !== trimmed,
    fingerprint: credentialFingerprint(trimmed),
    issues,
  };
}

/**
 * Returns non-secret metadata about Steadfast configuration so admins can diagnose
 * malformed, swapped, duplicated, or missing environment variables without exposing values.
 */
export function steadfastDiagnostics(): SteadfastDiagnostics {
  const api = inspectKey(process.env.STEADFAST_API_KEY);
  const secret = inspectKey(process.env.STEADFAST_SECRET_KEY);
  const apiTrimmed = process.env.STEADFAST_API_KEY?.trim() ?? "";
  const secretTrimmed = process.env.STEADFAST_SECRET_KEY?.trim() ?? "";
  return {
    apiKeySet: api.set,
    secretKeySet: secret.set,
    webhookTokenSet: !!process.env.STEADFAST_WEBHOOK_TOKEN?.trim(),
    apiKeyLength: api.length,
    secretKeyLength: secret.length,
    apiKeyRawLength: api.rawLength,
    secretKeyRawLength: secret.rawLength,
    apiKeyRawDiffersFromTrimmed: api.rawDiffersFromTrimmed,
    secretKeyRawDiffersFromTrimmed: secret.rawDiffersFromTrimmed,
    apiKeyFingerprint: api.fingerprint,
    secretKeyFingerprint: secret.fingerprint,
    keysIdentical: api.set && secret.set && apiTrimmed === secretTrimmed,
    apiKeyIssues: api.issues,
    secretKeyIssues: secret.issues,
    baseUrl: getBaseUrl(),
    customBaseUrl: !!process.env.STEADFAST_BASE_URL?.trim(),
  };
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
  const endpoint = `${getBaseUrl()}${path.startsWith("/") ? path : `/${path}`}`;
  let res: Response;
  try {
    res = await fetch(endpoint, {
      ...init,
      headers: headers(),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    if (e instanceof SteadfastError) throw e;
    // Status 0 marks "no answer": the booking may or may not have reached Steadfast.
    throw new SteadfastError("Couldn't reach Steadfast. Try again in a minute.", 0, undefined, endpoint);
  }
  const body = (await res.json().catch(() => null)) as
    (T & { status?: number; message?: string; errors?: unknown; attempts_left?: number }) | null;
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
    const attemptsLeft = typeof body?.attempts_left === "number" ? body.attempts_left : undefined;
    const attemptsNote = attemptsLeft !== undefined ? ` Attempts left: ${attemptsLeft}.` : "";
    throw new SteadfastError(
      text
        ? `Steadfast: ${text}${code === 401 ? " (HTTP 401)" : ""}${
            code === 401 && /not active/i.test(text)
              ? ". Steadfast says the merchant account isn't active for booking. Ask Steadfast to activate it."
              : ""
          }${attemptsNote}`
        : code === 401
          ? `Steadfast rejected the API key or secret key set on the server (HTTP 401).${attemptsNote}`
          : `Steadfast returned ${code}.`,
      code,
      attemptsLeft,
      endpoint,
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
  const expected = process.env.STEADFAST_WEBHOOK_TOKEN?.trim();
  if (!expected || !authorization?.startsWith("Bearer ")) return false;
  const got = Buffer.from(authorization.slice(7).trim());
  const want = Buffer.from(expected);
  return got.length === want.length && timingSafeEqual(got, want);
}

/**
 * Checks X-Signature: the hex HMAC-SHA256 of the raw request body, keyed with the webhook token.
 * Compared in constant time; a missing token, missing header or malformed signature fails.
 */
export function verifySteadfastSignature(rawBody: Buffer | string, signature: string | null): boolean {
  const token = process.env.STEADFAST_WEBHOOK_TOKEN?.trim();
  const given = signature?.trim().toLowerCase();
  if (!token || !given || !/^[0-9a-f]{64}$/.test(given)) return false;
  const want = createHmac("sha256", token).update(rawBody).digest();
  return timingSafeEqual(Buffer.from(given, "hex"), want);
}

/** Steadfast's Idempotency-Key, kept only when it is short and plain so it is safe to store. */
export function cleanIdempotencyKey(value: string | null): string | null {
  const v = value?.trim();
  return v && /^[A-Za-z0-9._:=-]{1,128}$/.test(v) ? v : null;
}

export type ParsedSteadfastWebhook =
  | { ok: false; error: string }
  | {
      ok: true;
      consignmentId: string;
      status: string | null;
      description: string | null;
      occurredAt: string | null;
    };

/** Safely parses and normalizes an incoming Steadfast webhook payload. */
export function parseSteadfastWebhookPayload(body: unknown): ParsedSteadfastWebhook {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { ok: false, error: "Invalid payload" };
  }
  const rec = body as Record<string, unknown>;
  const rawCid = rec.consignment_id;
  const consignmentId = typeof rawCid === "string" || typeof rawCid === "number" ? String(rawCid).trim() : "";
  if (!consignmentId || consignmentId.length > 100) {
    return { ok: false, error: "Missing consignment_id" };
  }
  const rawStatus =
    typeof rec.status === "string" ? rec.status : typeof rec.delivery_status === "string" ? rec.delivery_status : "";
  const normalizedStatus = rawStatus.trim().toLowerCase();
  let status: string | null = null;
  if (normalizedStatus) {
    if (!/^[a-z0-9_ .-]{1,64}$/.test(normalizedStatus)) {
      return { ok: false, error: "Invalid status" };
    }
    status = normalizedStatus;
  }
  const rawDesc =
    typeof rec.tracking_message === "string"
      ? rec.tracking_message
      : typeof rec.message === "string"
        ? rec.message
        : "";
  const description = rawDesc.trim().slice(0, 500) || null;
  const rawTime = rec.updated_at;
  let occurredAt: string | null = null;
  if (typeof rawTime === "string" && rawTime.trim()) {
    const parsed = new Date(rawTime.trim());
    if (!Number.isNaN(parsed.getTime())) occurredAt = parsed.toISOString();
  }
  return { ok: true, consignmentId, status, description, occurredAt };
}

export type SteadfastFraudScore = {
  phone: string;
  deliveryRatio: number | null;
  cancellationRatio: number | null;
  returnRatio: number | null;
  volumeBand: string | null;
  volumeRange: string | null;
  deliveredCount: number | null;
  cancelledCount: number | null;
  totalReports: number | null;
  doubtfulReports: boolean;
  fraudCategories: string[];
};

const numOrNull = (v: unknown) => {
  const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
};

/**
 * A customer's record across Steadfast merchants: GET /fraud_check/score/{phone} on the same keyed merchant API
 * (Api-Key and Secret-Key headers), documented by Steadfast's SDKs and in-panel API guide. It has its own small
 * lookup quota per merchant, so callers must only use it on an explicit admin click and cache the answer.
 * Throws SteadfastError with a plain-language message for 401, 403, 404, 429 and unreachable.
 */
export async function getSteadfastFraudScore(phone: string): Promise<SteadfastFraudScore> {
  if (!/^01[3-9]\d{8}$/.test(phone)) throw new SteadfastError("That isn't a valid Bangladeshi mobile number.");
  let body: Record<string, unknown>;
  try {
    body = await call<Record<string, unknown>>(`/fraud_check/score/${phone}`);
  } catch (e) {
    if (e instanceof SteadfastError) {
      if (e.status === 403)
        throw new SteadfastError("Steadfast didn't allow this lookup for the shop's account (HTTP 403).", 403);
      if (e.status === 404)
        throw new SteadfastError("Steadfast has no customer lookup on this API for the shop's account.", 404);
      if (e.status === 429)
        throw new SteadfastError("Steadfast's customer-lookup limit is used up for now. Try again later.", 429);
    }
    throw e;
  }
  const ratios = [
    body.delivery_ratio,
    body.cancellation_ratio,
    body.return_ratio,
    body.delivered_count,
    body.cancelled_count,
  ];
  // A 200 with none of the expected fields is not a result.
  if (!ratios.some((v) => v !== undefined) && body.total_reports === undefined)
    throw new SteadfastError("Steadfast returned an answer this page doesn't understand.");
  return {
    phone,
    deliveryRatio: numOrNull(body.delivery_ratio),
    cancellationRatio: numOrNull(body.cancellation_ratio),
    returnRatio: numOrNull(body.return_ratio),
    volumeBand: typeof body.volume_band === "string" ? body.volume_band : null,
    volumeRange: body.volume_range != null ? String(body.volume_range) : null,
    deliveredCount: numOrNull(body.delivered_count),
    cancelledCount: numOrNull(body.cancelled_count),
    totalReports: numOrNull(body.total_reports),
    doubtfulReports: body.doubtful_reports === true,
    fraudCategories: Array.isArray(body.fraud_categories) ? body.fraud_categories.map(String).slice(0, 10) : [],
  };
}
