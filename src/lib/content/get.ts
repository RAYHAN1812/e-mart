import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { parseContentDoc } from "./schema";
import { CONTENT_CACHE_TAG, CONTENT_KEY, SLOTS, type ContentDoc } from "./slots";

/** Published website text overrides. Publishing refreshes the cache tag, so changes show at once. */
export async function getSiteContent(): Promise<ContentDoc> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(CONTENT_CACHE_TAG);
  const db = createSupabasePublicClient();
  if (!db) return {};
  const { data } = await db.from("settings").select("value").eq("key", CONTENT_KEY).maybeSingle().throwOnError();
  const r = parseContentDoc(data?.value);
  return r.ok ? r.doc : {};
}

/** What a slot shows: null when hidden or empty, otherwise its text (the owner's or the default). */
export function slotText(doc: ContentDoc, key: string): string | null {
  const def = SLOTS.find((s) => s.key === key);
  const v = doc[key];
  if (!def || v?.hidden) return null;
  const text = v?.text?.trim() ? v.text.trim() : def.default;
  return text || null;
}
