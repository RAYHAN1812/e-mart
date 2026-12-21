/**
 * The fonts the owner can choose from. A fixed list: arbitrary font URLs are never accepted.
 * The font files themselves are declared in src/app/fonts.ts with next/font/google and self-hosted by Next.js.
 */
export const BENGALI_FONTS = [
  { id: "hind-siliguri", label: "Hind Siliguri" },
  { id: "anek-bangla", label: "Anek Bangla" },
  { id: "noto-sans-bengali", label: "Noto Sans Bengali" },
  { id: "noto-serif-bengali", label: "Noto Serif Bengali" },
  { id: "baloo-da-2", label: "Baloo Da 2" },
] as const;

export const ENGLISH_FONTS = [
  { id: "inter", label: "Inter" },
  { id: "roboto", label: "Roboto" },
  { id: "poppins", label: "Poppins" },
  { id: "open-sans", label: "Open Sans" },
] as const;

export const FONT_WEIGHTS = [400, 500, 600, 700] as const;

export type BengaliFontId = (typeof BENGALI_FONTS)[number]["id"];
export type EnglishFontId = (typeof ENGLISH_FONTS)[number]["id"];

/** null means "keep the current site fonts" (Hind Siliguri for text, Noto Sans Bengali for headings). */
export type Typography = { bengali: BengaliFontId | null; english: EnglishFontId | null };

export const TYPOGRAPHY_KEY = "site.typography";
export const TYPOGRAPHY_CACHE_TAG = "settings:typography";
export const DEFAULT_TYPOGRAPHY: Typography = { bengali: null, english: null };

export function parseTypography(raw: unknown): Typography {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const bn = BENGALI_FONTS.find((f) => f.id === o.bengali)?.id ?? null;
  const en = ENGLISH_FONTS.find((f) => f.id === o.english)?.id ?? null;
  return { bengali: bn, english: en };
}
