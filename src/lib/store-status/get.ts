import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { parseStoreStatus, STORE_STATUS_KEY, STORE_STATUS_TAG, type StoreStatus } from "./status";

/** Whether new orders are paused. Saving in Settings clears this copy at once. */
export async function getStoreStatus(): Promise<StoreStatus> {
  "use cache";
  cacheLife("catalog");
  cacheTag(STORE_STATUS_TAG);
  const db = createSupabasePublicClient();
  if (!db) return parseStoreStatus(null);
  const { data } = await db.from("settings").select("value").eq("key", STORE_STATUS_KEY).maybeSingle().throwOnError();
  return parseStoreStatus(data?.value);
}
