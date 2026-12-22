"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { saveSettings } from "@/lib/settings/write";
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
  const error = await saveSettings(f.get("versions"), { [TYPOGRAPHY_KEY]: { value, isPublic: true } });
  if (error) return { error };
  updateTag(TYPOGRAPHY_CACHE_TAG);
  revalidatePath("/", "layout");
  return { ok: "Saved. The whole website uses these fonts now." };
}

/** Puts the original fonts back. */
export async function resetTypography(versions: string): Promise<TypographyState> {
  await requirePermission("settings.write");
  const error = await saveSettings(versions, { [TYPOGRAPHY_KEY]: { value: parseTypography(null), isPublic: true } });
  if (error) return { error };
  updateTag(TYPOGRAPHY_CACHE_TAG);
  revalidatePath("/", "layout");
  return { ok: "Back to the original fonts." };
}
