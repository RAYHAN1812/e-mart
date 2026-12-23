import { connection, NextResponse } from "next/server";
import { UNFINISHED_DAYS } from "@/lib/checkout/retention";
import { noteProblem } from "@/lib/monitor";
import { allow } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * Removes unfinished checkouts that are past their time. Vercel calls it once a day (vercel.json). It takes no input,
 * says nothing about what it did, and only ever removes what had to go anyway, so it needs no secret.
 */
export async function GET() {
  await connection();
  const answer = (status: number) => new NextResponse(null, { status, headers: { "cache-control": "no-store" } });
  if (!(await allow("cleanup", "all", 6, 3600))) return answer(429);
  const { error } = await createSupabaseAdminClient().rpc("purge_unfinished_checkouts", { p_days: UNFINISHED_DAYS });
  if (error) {
    await noteProblem("order", "Delete old unfinished checkouts", error);
    return answer(500);
  }
  return answer(204);
}
