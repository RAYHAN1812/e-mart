import { Hind_Siliguri, Noto_Sans_Bengali } from "next/font/google";

/**
 * Headings: Noto Sans Bengali. Anek Bangla, used before, drew the digit "১" (and some conjuncts) badly,
 * and Noto has full Bengali Unicode coverage including digits, punctuation and conjuncts.
 */
export const notoBengali = Noto_Sans_Bengali({
  subsets: ["bengali", "latin"],
  weight: ["600", "700"],
  variable: "--font-display-face",
  display: "swap",
  // Headings fall back to the body face for a moment; the file is fetched only for the glyphs a page uses.
  preload: false,
});

/** Body text: Hind Siliguri, a highly legible Bengali and Latin text face. */
export const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const fontVariables = [notoBengali.variable, hindSiliguri.variable].join(" ");
