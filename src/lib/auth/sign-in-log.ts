import "server-only";
import { allow } from "@/lib/rate-limit";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Table name these notes carry in the audit log. */
export const SIGN_IN_LOG = "staff_sign_in";

/** "owner@example.com" becomes "ow…@example.com": enough to recognise an account, useless as an address list. */
export const maskEmail = (email: string) =>
  email
    .trim()
    .toLowerCase()
    .replace(/^([^@]{1,2})[^@]*/, "$1…");

/**
 * Notes a staff sign-in in the audit log, good or refused; never the password. A note that can't be saved never stops
 * the sign-in, and a flood of attempts can't fill the log.
 */
export async function recordSignIn(
  email: string,
  outcome: "signed in" | "wrong email or password" | "not a staff account" | "too many attempts",
  userId: string | null = null,
) {
  try {
    if (outcome !== "signed in") {
      console.warn(`[staff sign-in] refused: ${outcome}`);
      if (!(await allow("staff-login-log", "all", 200, 3600))) return;
    }
    const { error } = await createSupabaseAdminClient()
      .from("audit_logs")
      .insert({
        actor_id: userId,
        action: "INSERT",
        table_name: SIGN_IN_LOG,
        new_data: { name: maskEmail(email), outcome },
      });
    if (error) console.error("staff sign-in not recorded", error.code);
  } catch (e) {
    console.error("staff sign-in not recorded", e instanceof Error ? e.message : "unknown error");
  }
}
