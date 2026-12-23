import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * One completed order per browser per 24 hours. The browser gets a random id in an HttpOnly cookie (no
 * fingerprinting); only its hash is saved, in the order's attribution. Limits: a visitor who clears
 * cookies or uses another browser or phone is not recognised, and people sharing one browser are treated
 * as one. It is a brake on repeat and fake orders, not a guarantee.
 */
export const DEVICE_COOKIE = "sm_dev";
export const DEVICE_KEY = "_device";
export const DEVICE_WINDOW_HOURS = 24;
export const deviceBlockedText =
  "এই ডিভাইস থেকে ২৪ ঘণ্টায় একটি অর্ডার নেওয়া হয়। আরও পণ্য চাইলে আমাদের ফোন বা WhatsApp-এ জানান।";

export const deviceBusyText = "আপনার অর্ডারটি প্রক্রিয়া হচ্ছে। অনুগ্রহ করে কয়েক সেকেন্ড অপেক্ষা করুন।";

export const hashDevice = (id: string) => createHash("sha256").update(`sm-device:${id}`).digest("hex").slice(0, 32);

/** Reads the browser's id, creating the cookie on first use. */
export async function deviceHash(): Promise<string> {
  const jar = await cookies();
  let id = jar.get(DEVICE_COOKIE)?.value;
  if (!id || !/^[a-f0-9]{32}$/.test(id)) {
    id = randomBytes(16).toString("hex");
    jar.set(DEVICE_COOKIE, id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 60 * 60 * 24 * 365,
      path: "/",
    });
  }
  return hashDevice(id);
}

/**
 * True when this device already has a live (not cancelled or returned) order, or a checkout waiting for staff review, in
 * the last 24 hours. Without the second part a held shopper could send the same order again and again.
 */
export async function deviceHasRecentOrder(hash: string): Promise<boolean> {
  try {
    const since = new Date(Date.now() - DEVICE_WINDOW_HOURS * 3600_000).toISOString();
    const admin = createSupabaseAdminClient();
    const [orders, held] = await Promise.all([
      admin
        .from("orders")
        .select("id", { count: "exact", head: true })
        .eq(`attribution->>${DEVICE_KEY}`, hash)
        .gte("placed_at", since)
        .not("status", "in", "(cancelled,returned,refunded)"),
      admin
        .from("checkout_drafts")
        .select("id", { count: "exact", head: true })
        .eq(`attribution->>${DEVICE_KEY}`, hash)
        .eq("status", "held")
        .gte("held_at", since),
    ]);
    // If a check itself fails, let the customer order rather than lose a real sale.
    return (!orders.error && (orders.count ?? 0) > 0) || (!held.error && (held.count ?? 0) > 0);
  } catch {
    return false;
  }
}

/** Takes a short lock for this browser. If the lock service fails, the order goes ahead rather than being lost. */
export async function claimDeviceLock(hash: string, seconds = 30): Promise<boolean> {
  try {
    const { data, error } = await createSupabaseAdminClient().rpc("claim_device_lock", {
      p_hash: hash,
      p_seconds: seconds,
    });
    return error ? true : data !== false;
  } catch {
    return true;
  }
}

export async function releaseDeviceLock(hash: string): Promise<void> {
  try {
    await createSupabaseAdminClient().rpc("release_device_lock", { p_hash: hash });
  } catch {
    // The lock expires by itself.
  }
}
