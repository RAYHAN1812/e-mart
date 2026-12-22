import { NextResponse } from "next/server";
import { createSupabasePublicClient } from "@/lib/supabase/public";

let last: { ok: boolean; at: number } | null = null;

/**
 * For an uptime checker: 200 when the shop can read its database, 503 when it can't. It says nothing else, and asks the
 * database at most once every five seconds however often it is called.
 */
export async function GET() {
  if (!last || Date.now() - last.at > 5_000) {
    const db = createSupabasePublicClient();
    const ok = db
      ? await db
          .from("settings")
          .select("key")
          .limit(1)
          .retry(false)
          .abortSignal(AbortSignal.timeout(4_000))
          .then(
            (r) => !r.error,
            () => false,
          )
      : false;
    last = { ok, at: Date.now() };
  }
  return NextResponse.json({ ok: last.ok }, { status: last.ok ? 200 : 503, headers: { "Cache-Control": "no-store" } });
}
