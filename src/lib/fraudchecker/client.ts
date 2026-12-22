import "server-only";
import { parseFraudChecker, type FraudCheckerResult } from "./parse";

/** FRAUDCHECKER_BASE_URL is only for tests against a mock; leave it unset in production. */
const endpoint = () => process.env.FRAUDCHECKER_BASE_URL?.trim() || "https://fraudchecker.link/api/v1/qc/";
const TIMEOUT_MS = 10_000;

/** Carries only a plain-language message. It never contains the request URL, the API key or the response body. */
export class FraudCheckerError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = "FraudCheckerError";
  }
}

export const fraudCheckerConfigured = () => !!process.env.FRAUDCHECKER_API_KEY?.trim();

/** One lookup of a normalised Bangladeshi mobile number. Server-only; the key never leaves this function. */
export async function lookupFraudChecker(phone: string): Promise<FraudCheckerResult> {
  const key = process.env.FRAUDCHECKER_API_KEY?.trim();
  if (!key) throw new FraudCheckerError("FraudChecker is not set up on the server (FRAUDCHECKER_API_KEY is missing).");
  if (!/^01[3-9]\d{8}$/.test(phone)) throw new FraudCheckerError("That isn't a valid Bangladeshi mobile number.");
  const url = new URL(endpoint());
  url.searchParams.set("api_key", key);
  url.searchParams.set("phone", phone);
  let res: Response;
  try {
    res = await fetch(url, {
      cache: "no-store",
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (e) {
    const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
    throw new FraudCheckerError(
      timedOut ? "FraudChecker took too long to answer. Try again." : "FraudChecker couldn't be reached. Try again.",
    );
  }
  if (res.status === 401 || res.status === 403)
    throw new FraudCheckerError("FraudChecker didn't accept the shop's API key.", res.status);
  if (res.status === 429) {
    // The provider's own limit (not ours). Log what it said, with the key and long digit runs removed.
    const said = safeSnippet(await res.text().catch(() => ""), key);
    console.error(`FraudChecker: HTTP 429, retry-after=${res.headers.get("retry-after") ?? "none"}, said: ${said}`);
    throw new FraudCheckerError("FraudChecker's own limit is reached. Try again later.", 429);
  }
  if (!res.ok) throw new FraudCheckerError(`FraudChecker returned an error (HTTP ${res.status}).`, res.status);
  const text = await res.text().catch(() => "");
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    // Shape only: never the body text, which could echo the request.
    console.error(
      `FraudChecker: HTTP ${res.status}, not JSON (${res.headers.get("content-type") ?? "no content-type"}, ${text.length} chars, starts with "${/^[{[<]/.test(text) ? text[0] : "other"}")`,
    );
    throw new FraudCheckerError("FraudChecker returned an answer this page doesn't understand.");
  }
  const parsed = parseFraudChecker(body);
  if (!parsed) {
    console.error(`FraudChecker: HTTP ${res.status}, unrecognised JSON shape ${describeShape(body)}`);
    throw new FraudCheckerError("FraudChecker returned an answer this page doesn't understand.");
  }
  return parsed;
}

/** Key names and value types only (three levels), never values, so a log line can't leak a phone number or the key. */
function describeShape(v: unknown, depth = 0): string {
  if (Array.isArray(v)) return "array";
  if (v === null) return "null";
  if (typeof v !== "object") return typeof v;
  if (depth >= 3) return "object";
  return `{${Object.entries(v as Record<string, unknown>)
    .slice(0, 20)
    .map(
      ([k, x]) =>
        `${k
          .slice(0, 40)
          .replace(/\d{5,}/g, "#")
          .replace(/[^\w.#-]/g, "?")}:${describeShape(x, depth + 1)}`,
    )
    .join(",")}}`;
}

/** A short, single-line piece of the provider's own error text, with the key and any long digit run removed. */
function safeSnippet(text: string, key: string): string {
  let t = text;
  try {
    const j = JSON.parse(text) as Record<string, unknown>;
    const m = j.message ?? j.error ?? j.detail;
    if (typeof m === "string") t = m;
  } catch {
    /* plain text */
  }
  if (key) t = t.split(key).join("[key]");
  return (
    t
      .replace(/\d{5,}/g, "#")
      .replace(/[^\x20-\x7e]/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 160) || "(empty)"
  );
}
