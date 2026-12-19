"use server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SyncState = { ok?: string; error?: string };

const FINAL = ["delivered", "partial_delivered", "cancelled", "returned", "failed", "booking"];
const BATCH = 20;

/**
 * Asks Steadfast and Pathao for the latest status of shipments that aren't finished yet, oldest check first.
 * It only reads statuses: it never books or changes a courier order.
 */
export async function syncPendingShipments(): Promise<SyncState> {
  await requirePermission("orders.write");
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("shipments")
    .select("id, courier, consignment_id, status")
    .in("courier", ["steadfast", "pathao"])
    .not("consignment_id", "is", null)
    .not("status", "in", `(${FINAL.join(",")})`)
    .order("last_synced_at", { ascending: true, nullsFirst: true })
    .limit(BATCH);
  if (error) return { error: "Couldn't load the shipments to check." };
  const rows = (data ?? []) as {
    id: string;
    courier: "steadfast" | "pathao";
    consignment_id: string;
    status: string;
  }[];
  if (!rows.length) return { ok: "Nothing to sync: every shipment is already finished." };

  const { applyCourierUpdate } = await import("@/lib/couriers/book");
  const { steadfastStatus } = await import("@/lib/couriers/steadfast");
  const { pathaoStatus } = await import("@/lib/couriers/pathao");
  let changed = 0;
  let failed = 0;
  let firstError = "";
  // A few at a time, so a slow courier doesn't hold up the whole page.
  for (let i = 0; i < rows.length; i += 4) {
    const results = await Promise.allSettled(
      rows.slice(i, i + 4).map(async (r) => {
        const status =
          r.courier === "steadfast" ? await steadfastStatus(r.consignment_id) : await pathaoStatus(r.consignment_id);
        await applyCourierUpdate(r.courier, r.consignment_id, status, { source: "bulk_sync", status });
        return status !== r.status;
      }),
    );
    for (const res of results) {
      if (res.status === "fulfilled") changed += res.value ? 1 : 0;
      else {
        failed += 1;
        firstError ||= res.reason instanceof Error ? res.reason.message : "Courier check failed.";
      }
    }
  }
  revalidatePath("/admin/couriers");
  revalidatePath("/admin/suppliers");
  revalidatePath("/admin/orders");
  const summary = `Checked ${rows.length}, ${changed} changed${failed ? `, ${failed} failed` : ""}.`;
  return failed ? { error: `${summary} ${firstError}` } : { ok: summary };
}
