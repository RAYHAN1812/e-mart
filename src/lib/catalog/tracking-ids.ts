import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";

/**
 * Short numeric product tracking ids (101-999) for the data layer and ads. The uuid stays the database key;
 * this map (uuid -> short id) only changes what analytics events carry.
 */
export async function getTrackingIds(): Promise<Record<string, string>> {
  "use cache";
  cacheLife("catalog");
  cacheTag("catalog");
  const db = createSupabasePublicClient();
  if (!db) return {};
  const { data } = await db
    .from("products")
    .select("id,public_id")
    .not("public_id", "is", null)
    .limit(1000)
    .throwOnError();
  return Object.fromEntries((data ?? []).map((r) => [r.id as string, String(r.public_id)]));
}

/** The short id for a product, or the uuid when it has none yet. */
export const trackId = (map: Record<string, string>, productId: string) => map[productId] ?? productId;
