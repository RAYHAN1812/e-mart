"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { parseContentDoc } from "@/lib/content/schema";
import { CONTENT_CACHE_TAG, CONTENT_DRAFT_KEY, CONTENT_KEY } from "@/lib/content/slots";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ContentState = { ok?: string; error?: string };

/** Saves the editor's changes as a draft: visitors don't see it until it is published. */
export async function saveContentDraft(raw: string): Promise<ContentState> {
  await requirePermission("settings.write");
  const parsed = parseContentDoc(safeJson(raw));
  if (!parsed.ok) return { error: parsed.error };
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("settings")
    .upsert({ key: CONTENT_DRAFT_KEY, value: parsed.doc, is_public: false }, { onConflict: "key" });
  if (error) return { error: "Couldn't save the draft." };
  revalidatePath("/admin/settings");
  return { ok: "Draft saved. Visitors still see the published version." };
}

/** Publishes: the document becomes the live website text and the cached copy is refreshed at once. */
export async function publishContent(raw: string): Promise<ContentState> {
  await requirePermission("settings.write");
  const parsed = parseContentDoc(safeJson(raw));
  if (!parsed.ok) return { error: parsed.error };
  const db = await createSupabaseServerClient();
  const live = await db
    .from("settings")
    .upsert({ key: CONTENT_KEY, value: parsed.doc, is_public: true }, { onConflict: "key" });
  if (live.error) return { error: "Couldn't publish. Nothing was changed." };
  await db
    .from("settings")
    .upsert({ key: CONTENT_DRAFT_KEY, value: parsed.doc, is_public: false }, { onConflict: "key" });
  updateTag(CONTENT_CACHE_TAG);
  revalidatePath("/admin/settings");
  return { ok: "Published. The website shows these texts now." };
}

/** Throws the draft away so the editor starts from what is live again. */
export async function discardContentDraft(): Promise<ContentState> {
  await requirePermission("settings.write");
  const db = await createSupabaseServerClient();
  const { error } = await db.from("settings").delete().eq("key", CONTENT_DRAFT_KEY);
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
