import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { parseVersions } from "./versions";

export const STALE_TEXT =
  "Someone changed these settings after you opened this page. Nothing was saved. Reload the page to see their changes, then make yours again.";
const FAILED_TEXT = "Couldn't save. Check your connection and try again.";

type Write = {
  /** The new value, or a function that builds it from what is saved now (for forms that edit part of a row). */
  value: unknown | ((current: unknown) => unknown);
  isPublic?: boolean;
};

/**
 * Saves settings rows with the signed-in staff member's own rights. `versions` is what the form was opened with: if a
 * row has changed since, nothing is written. Returns the reason when it wasn't saved, or null.
 */
export async function saveSettings(versions: unknown, writes: Record<string, Write>): Promise<string | null> {
  const opened = parseVersions(versions);
  const keys = Object.keys(writes);
  const db = await createSupabaseServerClient();
  const { data: rows, error } = await db.from("settings").select("key, value, updated_at").in("key", keys);
  if (error) return FAILED_TEXT;
  const current = new Map((rows ?? []).map((r) => [r.key as string, r as { value: unknown; updated_at: string }]));
  if (keys.some((k) => (opened[k] ?? "") !== (current.get(k)?.updated_at ?? ""))) return STALE_TEXT;
  for (const key of keys) {
    const w = writes[key];
    const row = current.get(key);
    const value = typeof w.value === "function" ? (w.value as (c: unknown) => unknown)(row?.value) : w.value;
    if (row) {
      // The date is checked again by the write itself, so two saves at the same moment can't overwrite each other.
      const r = await db
        .from("settings")
        .update({ value })
        .eq("key", key)
        .eq("updated_at", row.updated_at)
        .select("key");
      if (r.error) return FAILED_TEXT;
      if (!r.data?.length) return STALE_TEXT;
    } else {
      const r = await db.from("settings").insert({ key, value, is_public: w.isPublic ?? false });
      if (r.error) return r.error.code === "23505" ? STALE_TEXT : FAILED_TEXT;
    }
  }
  return null;
}
