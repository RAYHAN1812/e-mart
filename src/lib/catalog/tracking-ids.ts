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

/** Category and brand name of each product, for the events of the checkout, whose lines don't carry them. */
export async function getTrackingNames(): Promise<Record<string, { category?: string; brand?: string }>> {
  "use cache";
  cacheLife("catalog");
  cacheTag("catalog");
  const db = createSupabasePublicClient();
  if (!db) return {};
  const { data } = await db.from("products").select("id,categories(name),brands(name)").limit(1000).throwOnError();
  const rows = (data ?? []) as unknown as {
    id: string;
    categories: { name: string } | null;
    brands: { name: string } | null;
  }[];
  return Object.fromEntries(rows.map((r) => [r.id, { category: r.categories?.name, brand: r.brands?.name }]));
}

/** The short id for a product, or the uuid when it has none yet. */
export const trackId = (map: Record<string, string>, productId: string) => map[productId] ?? productId;
