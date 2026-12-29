"use server";
import { revalidatePath } from "next/cache";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { lookSignature } from "@/lib/look-signature";
import type { LiveResult } from "@/lib/when-live";
import { requirePermission } from "@/lib/auth/session";
import { parseContentDoc } from "@/lib/content/schema";
import { CONTENT_CACHE_TAG, CONTENT_DRAFT_KEY, CONTENT_KEY } from "@/lib/content/slots";
import { parseVersions } from "@/lib/settings/versions";
import { saveSettings, STALE_TEXT } from "@/lib/settings/write";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ContentState = LiveResult;

/** Saves the editor's changes as a draft: visitors don't see it until it is published. */
export async function saveContentDraft(raw: string, versions: string): Promise<ContentState> {
  await requirePermission("settings.write");
  const parsed = parseContentDoc(safeJson(raw));
  if (!parsed.ok) return { error: parsed.error };
  const error = await saveSettings(versions, { [CONTENT_DRAFT_KEY]: { value: parsed.doc } });
  if (error) return { error };
  revalidatePath("/admin/settings");
  return { ok: "Draft saved. Visitors still see the published version." };
}

/** Publishes: the document becomes the live website text and the cached copy is refreshed at once. */
export async function publishContent(raw: string, versions: string): Promise<ContentState> {
  await requirePermission("settings.write");
  const parsed = parseContentDoc(safeJson(raw));
  if (!parsed.ok) return { error: parsed.error };
  const error = await saveSettings(versions, {
    [CONTENT_KEY]: { value: parsed.doc, isPublic: true },
    [CONTENT_DRAFT_KEY]: { value: parsed.doc },
  });
  if (error) return { error };
  refreshShop(CONTENT_CACHE_TAG);
  revalidatePath("/admin/settings");
  return { ok: "Published. The website shows these texts now.", look: await lookSignature() };
}

/** Throws the draft away so the editor starts from what is live again. */
export async function discardContentDraft(versions: string): Promise<ContentState> {
  await requirePermission("settings.write");
  const db = await createSupabaseServerClient();
  // Only the draft that was on screen: one saved by someone else since then stays.
  const { data: gone, error } = await db
    .from("settings")
    .delete()
    .eq("key", CONTENT_DRAFT_KEY)
    .eq("updated_at", parseVersions(versions)[CONTENT_DRAFT_KEY] || new Date(0).toISOString())
    .select("key");
  if (!error && !gone?.length && parseVersions(versions)[CONTENT_DRAFT_KEY]) return { error: STALE_TEXT };
  if (error) return { error: "Couldn't discard the draft." };
  revalidatePath("/admin/settings");
  return { ok: "Draft discarded." };
}

function safeJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
