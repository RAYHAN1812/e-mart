import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { mergeUiSettings, UI_CACHE_TAG, UI_SETTINGS_KEY, type UiSettings } from "./schema";

/** Public storefront display settings. Admin saves refresh the cache tag, so changes show at once. */
export async function getUiSettings(): Promise<UiSettings> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(UI_CACHE_TAG);
  const db = createSupabasePublicClient();
  if (!db) return mergeUiSettings(null);
  const { data } = await db.from("settings").select("value").eq("key", UI_SETTINGS_KEY).maybeSingle().throwOnError();
  return mergeUiSettings(data?.value ?? null);
}
