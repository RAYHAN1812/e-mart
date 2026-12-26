import {
  Anek_Bangla,
  Baloo_Da_2,
  Hind_Siliguri,
  Inter,
  Lato,
  Manrope,
  Montserrat,
  Noto_Sans,
  Noto_Sans_Bengali,
  Noto_Serif_Bengali,
  Nunito,
  Open_Sans,
  Poppins,
  Roboto,
} from "next/font/google";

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

/**
 * Body text: Hind Siliguri, a highly legible Bengali and Latin text face.
 * Not preloaded: Next.js can't know which font the owner picked in Settings, so every page fetched these six files
 * (132 KB) ahead of its pictures even when the shop shows another font. Text appears in the fallback face at once.
 */
export const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-body",
  display: "swap",
  preload: false,
});

export const fontVariables = [notoBengali.variable, hindSiliguri.variable].join(" ");

/**
 * Optional faces for the typography setting (Admin -> Settings). They are declared here so Next.js self-hosts
 * them, but the root layout only attaches the ones the owner picked, so visitors never download the rest.
 * `preload: false` keeps them out of the preload hints; `display: swap` avoids invisible text.
 */
const hindOpt = Hind_Siliguri({
  display: "swap",
  preload: false,
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--f-hind-siliguri",
});
const anekOpt = Anek_Bangla({
  display: "swap",
  preload: false,
  subsets: ["bengali", "latin"],
  variable: "--f-anek-bangla",
});
const notoSansOpt = Noto_Sans_Bengali({
  display: "swap",
  preload: false,
  subsets: ["bengali", "latin"],
  variable: "--f-noto-sans-bengali",
});
const notoSerifOpt = Noto_Serif_Bengali({
  display: "swap",
  preload: false,
  subsets: ["bengali", "latin"],
  variable: "--f-noto-serif-bengali",
});
const balooOpt = Baloo_Da_2({
  display: "swap",
  preload: false,
  subsets: ["bengali", "latin"],
  variable: "--f-baloo-da-2",
});
const interOpt = Inter({ display: "swap", preload: false, subsets: ["latin"], variable: "--f-inter" });
const robotoOpt = Roboto({ display: "swap", preload: false, subsets: ["latin"], variable: "--f-roboto" });
const poppinsOpt = Poppins({
  display: "swap",
  preload: false,
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--f-poppins",
});
const openSansOpt = Open_Sans({ display: "swap", preload: false, subsets: ["latin"], variable: "--f-open-sans" });
const latoOpt = Lato({
  display: "swap",
  preload: false,
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--f-lato",
});
const montserratOpt = Montserrat({ display: "swap", preload: false, subsets: ["latin"], variable: "--f-montserrat" });
const notoSansLatinOpt = Noto_Sans({ display: "swap", preload: false, subsets: ["latin"], variable: "--f-noto-sans" });
const nunitoOpt = Nunito({ display: "swap", preload: false, subsets: ["latin"], variable: "--f-nunito" });
const manropeOpt = Manrope({ display: "swap", preload: false, subsets: ["latin"], variable: "--f-manrope" });

export const optionalFonts = {
  "hind-siliguri": hindOpt,
  "anek-bangla": anekOpt,
  "noto-sans-bengali": notoSansOpt,
  "noto-serif-bengali": notoSerifOpt,
  "baloo-da-2": balooOpt,
  inter: interOpt,
  roboto: robotoOpt,
  poppins: poppinsOpt,
  "open-sans": openSansOpt,
  lato: latoOpt,
  montserrat: montserratOpt,
  "noto-sans": notoSansLatinOpt,
  nunito: nunitoOpt,
  manrope: manropeOpt,
} as const;

/** CSS classes that define the font variables for the given ids (only those fonts get attached). */
export const fontClasses = (ids: string[]) =>
  ids
    .map((id) => optionalFonts[id as keyof typeof optionalFonts]?.variable)
    .filter(Boolean)
    .join(" ");
