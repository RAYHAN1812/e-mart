"use server";
import { revalidatePath } from "next/cache";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { lookSignature } from "@/lib/look-signature";
import type { LiveResult } from "@/lib/when-live";
import { getBrand } from "@/lib/brand/get-brand";
import { contrastRatio } from "@/lib/brand/theme";
import { requirePermission } from "@/lib/auth/session";
import { saveSettings } from "@/lib/settings/write";
import {
  BENGALI_FONTS,
  ENGLISH_FONTS,
  parseTypography,
  TYPOGRAPHY_CACHE_TAG,
  TYPOGRAPHY_KEY,
} from "@/lib/typography/catalog";

export type TypographyState = LiveResult;

const count = (o: unknown) => Object.keys((o ?? {}) as object).length;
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
  let styles: unknown;
  try {
    styles = JSON.parse(val(f, "styles") || "{}");
  } catch {
    return { error: "These settings could not be read. Reload the page and try again." };
  }
  const value = parseTypography({ bengali: bn, english: en, styles });
  if (
    JSON.stringify(Object.values(value.styles ?? {}).map(count)) !==
    JSON.stringify(
      Object.values(styles as object)
        .map(count)
        .filter(Boolean),
    )
  )
    return { error: "One of the text sizes or spacings is outside its limits." };
  const { panel } = (await getBrand()).colors;
  if (Object.values(value.styles ?? {}).some((l) => l.color && contrastRatio(l.color, panel) < 3))
    return { error: "One of the text colours is too close to the background. Pick a darker one." };
  const error = await saveSettings(f.get("versions"), { [TYPOGRAPHY_KEY]: { value, isPublic: true } });
  if (error) return { error };
  refreshShop(TYPOGRAPHY_CACHE_TAG);
  revalidatePath("/", "layout");
  return { ok: "Saved. The whole website uses these fonts now.", look: await lookSignature() };
}

/** Puts the original fonts back. */
export async function resetTypography(versions: string): Promise<TypographyState> {
  await requirePermission("settings.write");
  const error = await saveSettings(versions, { [TYPOGRAPHY_KEY]: { value: parseTypography(null), isPublic: true } });
  if (error) return { error };
  refreshShop(TYPOGRAPHY_CACHE_TAG);
  revalidatePath("/", "layout");
  return { ok: "Back to the original fonts.", look: await lookSignature() };
}
