import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { DEFAULT_TYPOGRAPHY, parseTypography, TYPOGRAPHY_CACHE_TAG, TYPOGRAPHY_KEY, type Typography } from "./catalog";

/** The published typography choice. Saving refreshes the cache tag, so a change shows at once. */
export async function getTypography(): Promise<Typography> {
  "use cache";
  cacheLife("catalogSlow");
  cacheTag(TYPOGRAPHY_CACHE_TAG);
  const db = createSupabasePublicClient();
  if (!db) return DEFAULT_TYPOGRAPHY;
  const { data } = await db.from("settings").select("value").eq("key", TYPOGRAPHY_KEY).maybeSingle().throwOnError();
  return parseTypography(data?.value);
}

/** The font ids to attach to <html>: the picks for the site and for single kinds of text, and Hind Siliguri for Bengali when only English was chosen. */
export function typographyFontIds(t: Typography): string[] {
  const looks = Object.values(t.styles ?? {}).flatMap((l) => (l.font ? [l.font] : []));
  return [...new Set([...siteFontIds(t), ...looks])];
}

function siteFontIds(t: Typography): string[] {
  if (!t.bengali && !t.english) return [];
  const ids: string[] = [];
  if (t.english) ids.push(t.english);
  ids.push(t.bengali ?? "hind-siliguri");
  return ids;
}

/** Inline CSS variables for the chosen faces: English first (Latin glyphs), then Bengali, then system fonts. */
export function typographyStyle(t: Typography): Record<string, string> {
  const ids = siteFontIds(t);
  if (!ids.length) return {};
  const stack = `${ids.map((id) => `var(--f-${id})`).join(", ")}, system-ui, sans-serif`;
  return { "--font-body": stack, "--font-display-face": stack };
}
