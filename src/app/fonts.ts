import {
  Anek_Bangla,
  Baloo_Da_2,
  Hind_Siliguri,
  Inter,
  Noto_Sans_Bengali,
  Noto_Serif_Bengali,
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

/** Body text: Hind Siliguri, a highly legible Bengali and Latin text face. */
export const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const fontVariables = [notoBengali.variable, hindSiliguri.variable].join(" ");

/**
 * Optional faces for the typography setting (Admin -> Settings). They are declared here so Next.js self-hosts
 * them, but the root layout only attaches the ones the owner picked, so visitors never download the rest.
 * `preload: false` keeps them out of the preload hints; `display: swap` avoids invisible text.
 */
const shared = { display: "swap", preload: false } as const;
const bn = ["bengali", "latin"] as const;
export const optionalFonts = {
  "hind-siliguri": Hind_Siliguri({
    ...shared,
    subsets: [...bn],
    weight: ["400", "500", "600", "700"],
    variable: "--f-hind-siliguri",
  }),
  "anek-bangla": Anek_Bangla({ ...shared, subsets: [...bn], variable: "--f-anek-bangla" }),
  "noto-sans-bengali": Noto_Sans_Bengali({ ...shared, subsets: [...bn], variable: "--f-noto-sans-bengali" }),
  "noto-serif-bengali": Noto_Serif_Bengali({ ...shared, subsets: [...bn], variable: "--f-noto-serif-bengali" }),
  "baloo-da-2": Baloo_Da_2({ ...shared, subsets: [...bn], variable: "--f-baloo-da-2" }),
  inter: Inter({ ...shared, subsets: ["latin"], variable: "--f-inter" }),
  roboto: Roboto({ ...shared, subsets: ["latin"], variable: "--f-roboto" }),
  poppins: Poppins({ ...shared, subsets: ["latin"], weight: ["400", "500", "600", "700"], variable: "--f-poppins" }),
  "open-sans": Open_Sans({ ...shared, subsets: ["latin"], variable: "--f-open-sans" }),
} as const;

/** CSS classes that define the font variables for the given ids (only those fonts get attached). */
export const fontClasses = (ids: string[]) =>
  ids
    .map((id) => optionalFonts[id as keyof typeof optionalFonts]?.variable)
    .filter(Boolean)
    .join(" ");
