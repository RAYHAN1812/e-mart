import { z } from "zod";

/**
 * Brand settings schema. The values below are only the defaults used before
 * the database `settings` row exists. Every page, email, invoice and social
 * image reads the brand through `getBrand()`, never from this file directly.
 */
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a 6-digit hex colour like #006B43");

export const fontKeys = ["anek-bangla", "hind-siliguri"] as const;
export type FontKey = (typeof fontKeys)[number];

export const brandSchema = z.object({
  name: z.string().min(1).max(60),
  legalName: z.string().min(1).max(120),
  tagline: z.string().max(140),
  /** The moving line at the top of every page. Empty: a welcome line built from the contact details. */
  announcement: z.string().max(400).default(""),
  logo: z.object({
    wordmarkUrl: z.string().nullable(),
    markUrl: z.string().nullable(),
    alt: z.string().min(1),
  }),
  colors: z.object({
    primary: hex,
    primaryForeground: hex,
    accent: hex,
    accentForeground: hex,
    surface: hex,
    ink: hex,
    sale: hex,
  }),
  fonts: z.object({
    display: z.enum(fontKeys),
    body: z.enum(fontKeys),
    bangla: z.enum(fontKeys),
  }),
  contact: z.object({
    phone: z.string(),
    whatsapp: z.string(),
    email: z.string().email(),
    address: z.string(),
    hours: z.string(),
  }),
  social: z.object({
    facebook: z.string().url().nullable(),
    instagram: z.string().url().nullable(),
    youtube: z.string().url().nullable(),
    tiktok: z.string().url().nullable(),
  }),
  seo: z.object({
    titleTemplate: z.string().includes("%s"),
    defaultTitle: z.string(),
    defaultDescription: z.string().max(200),
    ogImageUrl: z.string().nullable(),
  }),
  currency: z.object({ code: z.literal("BDT"), symbol: z.string() }),
  orderNumberPrefix: z.string().regex(/^[A-Z]{2,4}$/),
});

export type Brand = z.infer<typeof brandSchema>;

export const defaultBrand: Brand = {
  name: "Sadid Mart",
  legalName: "Sadid Mart",
  tagline: "Shop Smart, Live Better.",
  announcement: "",
  logo: { wordmarkUrl: null, markUrl: null, alt: "Sadid Mart" },
  colors: {
    primary: "#006B43",
    primaryForeground: "#FFFFFF",
    // Brand orange. White text on it is too faint to read, so buttons use dark text.
    accent: "#FF7900",
    accentForeground: "#1A1A1A",
    surface: "#F4F7F5",
    ink: "#15201B",
    // A deeper orange for discount text and sale badges, readable on white.
    sale: "#A84300",
  },
  fonts: { display: "anek-bangla", body: "hind-siliguri", bangla: "hind-siliguri" },
  contact: {
    phone: "",
    whatsapp: "",
    email: "support@example.com",
    address: "ঢাকা, বাংলাদেশ",
    hours: "প্রতিদিন সকাল ১০টা থেকে রাত ১০টা",
  },
  social: { facebook: null, instagram: null, youtube: null, tiktok: null },
  seo: {
    titleTemplate: "%s | Sadid Mart",
    defaultTitle: "Sadid Mart: বাংলাদেশে অনলাইন কেনাকাটা",
    defaultDescription:
      "ইলেকট্রনিক্স, ফ্যাশন, ঘর ও লাইফস্টাইল পণ্য অনলাইনে কিনুন। ৬৪ জেলায় ডেলিভারি আর ক্যাশ অন ডেলিভারি সুবিধা।",
    ogImageUrl: null,
  },
  currency: { code: "BDT", symbol: "৳" },
  orderNumberPrefix: "SM",
};
