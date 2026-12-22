import "server-only";
import { countOf } from "@/lib/bn";
import { noteProblem } from "@/lib/monitor";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/** Table name these notes carry in the audit log. */
export const EXPORT_LOG = "order_export";

/** Notes who took customer data out of the shop. False when that failed; then the file must not be given out. */
export async function recordExport(userId: string, name: string, orders: number): Promise<boolean> {
  const { error } = await createSupabaseAdminClient()
    .from("audit_logs")
    .insert({
      actor_id: userId,
      action: "INSERT",
      table_name: EXPORT_LOG,
      new_data: { name, outcome: `downloaded (${countOf(orders, "order")})` },
    });
  if (error) await noteProblem("page", "order download note", error);
  return !error;
}
