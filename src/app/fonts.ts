import { Anek_Bangla, Hind_Siliguri } from "next/font/google";

/** Headings: Anek Bangla, drawn for Bengali first with matching Latin. */
export const anekBangla = Anek_Bangla({
  subsets: ["bengali", "latin"],
  variable: "--font-display-face",
  display: "swap",
});

/** Body text: Hind Siliguri, a highly legible Bengali and Latin text face. */
export const hindSiliguri = Hind_Siliguri({
  subsets: ["bengali", "latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-body",
  display: "swap",
});

export const fontVariables = [anekBangla.variable, hindSiliguri.variable].join(" ");
