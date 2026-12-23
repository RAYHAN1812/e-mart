import "server-only";
import { headers } from "next/headers";
import { burst } from "@/lib/burst";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { serverEnv } from "@/lib/env.server";
import { LIMITS, type LimitName } from "@/lib/limits";

const loopback = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1", "unknown", ""]);

/** One IPv6 connection owns 2^64 addresses, all with the same first four groups, so those four stand for it. */
export function networkOf(ip: string): string {
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [start, end] = ip.split("::").map((part) => part.split(":").filter(Boolean));
  const groups = end ? [...start, ...Array(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end] : start;
  return `${groups
    .slice(0, 4)
    .map((g) => g.replace(/^0+(?=.)/, ""))
    .join(":")}::/64`;
}

/**
 * The visitor's network as the hosting proxy reports it, or "" when it isn't known or is this
 * machine itself (local use). An empty key skips the per-IP limit, so a server that doesn't pass
 * real addresses never puts every shopper under one shared limit.
 */
export async function clientIp(): Promise<string> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim().slice(0, 64);
  return loopback.has(ip) ? "" : networkOf(ip);
}

/**
 * Counts one attempt against `limit` per `windowSeconds` for this action and key (an IP, phone
 * or email). False means "too many, try later". If the database can't be reached it lets the
 * request through rather than locking real customers out, unless `failClosed` is set.
 */
export async function allow(
  action: string,
  key: string,
  limit: number,
  windowSeconds: number,
  /** For limits that guard paid or quota-limited outside calls: when the check can't be verified, say "no". */
  failClosed = false,
): Promise<boolean> {
  if (!serverEnv.SUPABASE_SECRET_KEY || !key) return !failClosed;
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("hit_rate_limit", {
      p_key: `${action}:${key.toLowerCase()}`,
      p_limit: limit,
      p_window_seconds: windowSeconds,
    });
    if (error) {
      console.error("rate limit check failed", error.message);
      return !failClosed;
    }
    // Fail closed also covers an answer that isn't a clear yes.
    return failClosed ? data === true : data !== false;
  } catch (e) {
    console.error("rate limit check failed", e);
    return !failClosed;
  }
}

/** `allow` with the numbers from src/lib/limits.ts. */
export const within = (name: LimitName, key: string) => allow(name, key, LIMITS[name].max, LIMITS[name].seconds);

export const tooMany = "Too many attempts. Please wait a few minutes and try again.";

/** For public product and search addresses: the answer to send when one network floods them, otherwise null. */
export async function flooded(): Promise<Response | null> {
  const ip = await clientIp();
  const { max, seconds } = LIMITS["api-ip"];
  if (!ip || burst(`api:${ip}`, max, seconds)) return null;
  return Response.json({ error: tooMany }, { status: 429, headers: { "Retry-After": String(seconds) } });
}
