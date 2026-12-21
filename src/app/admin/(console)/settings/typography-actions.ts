"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  BENGALI_FONTS,
  ENGLISH_FONTS,
  parseTypography,
  TYPOGRAPHY_CACHE_TAG,
  TYPOGRAPHY_KEY,
} from "@/lib/typography/catalog";

export type TypographyState = { ok?: string; error?: string };

const val = (f: FormData, k: string) => String(f.get(k) ?? "");

/** Saves the chosen fonts. Only ids from the built-in list are accepted; "default" keeps the current site fonts. */
export async function saveTypography(_: TypographyState, f: FormData): Promise<TypographyState> {
  await requirePermission("settings.write");
  const bn = val(f, "bengali");
  const en = val(f, "english");
  if (
    (bn !== "default" && !BENGALI_FONTS.some((x) => x.id === bn)) ||
    (en !== "default" && !ENGLISH_FONTS.some((x) => x.id === en))
  )
    return { error: "Pick fonts from the list." };
  const value = parseTypography({ bengali: bn, english: en });
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("settings")
    .upsert({ key: TYPOGRAPHY_KEY, value, is_public: true }, { onConflict: "key" });
  if (error) return { error: "Couldn't save the fonts." };
  updateTag(TYPOGRAPHY_CACHE_TAG);
  revalidatePath("/", "layout");
  return { ok: "Saved. The whole website uses these fonts now." };
}

/** Removes the choice, so the site goes back to its original fonts. */
export async function resetTypography(): Promise<TypographyState> {
  await requirePermission("settings.write");
  const db = await createSupabaseServerClient();
  const { error } = await db.from("settings").delete().eq("key", TYPOGRAPHY_KEY);
  if (error) return { error: "Couldn't reset the fonts." };
  updateTag(TYPOGRAPHY_CACHE_TAG);
  revalidatePath("/", "layout");
  return { ok: "Back to the original fonts." };
}
