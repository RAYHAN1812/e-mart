import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { resolveTrackingConfig, TRACKING_KEY, TRACKING_TAG, type TrackingConfig } from "./config";

/** Public tracking settings. Admin saves refresh the cache tag, so changes show at once. */
export async function getTrackingConfig(): Promise<TrackingConfig> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(TRACKING_TAG);
  const db = createSupabasePublicClient();
  const { data } = db
    ? await db.from("settings").select("value").eq("key", TRACKING_KEY).maybeSingle().throwOnError()
    : { data: null };
  return resolveTrackingConfig(data?.value, process.env.NEXT_PUBLIC_GTM_ID);
}
