import { Anek_Bangla, Fraunces, Inter } from "next/font/google";

export const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display-face",
  axes: ["SOFT", "opsz"],
  display: "swap",
});

export const inter = Inter({ subsets: ["latin"], variable: "--font-body", display: "swap" });

export const anekBangla = Anek_Bangla({
  subsets: ["bengali", "latin"],
  variable: "--font-bangla",
  display: "swap",
});

export const fontVariables = [fraunces.variable, inter.variable, anekBangla.variable].join(" ");
