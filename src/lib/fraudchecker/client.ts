import "server-only";
import { parseFraudChecker, type FraudCheckerResult } from "./parse";

const ENDPOINT = "https://fraudchecker.link/api/v1/qc/";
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
  const url = new URL(ENDPOINT);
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
  if (res.status === 429) throw new FraudCheckerError("FraudChecker's own limit is reached. Try again later.", 429);
  if (!res.ok) throw new FraudCheckerError(`FraudChecker returned an error (HTTP ${res.status}).`, res.status);
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    throw new FraudCheckerError("FraudChecker returned an answer this page doesn't understand.");
  }
  const parsed = parseFraudChecker(body);
  if (!parsed) throw new FraudCheckerError("FraudChecker returned an answer this page doesn't understand.");
  return parsed;
}
