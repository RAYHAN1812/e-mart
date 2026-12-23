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
  /** Short text under the logo in the footer. */
  about: z.string().max(300).default("Your one-stop shop for all your needs. Quality products at affordable prices."),
  /** Category slugs left out of the footer's category list. */
  footerHiddenCategories: z.array(z.string().max(80)).max(50).default([]),
  /** Smart Customer Memory: signed-in shoppers get their saved details at checkout and one-click reorder. */
  customerMemory: z.boolean().default(true),
  logo: z.object({
    wordmarkUrl: z.string().nullable(),
    markUrl: z.string().nullable(),
    /** Browser tab icon. Empty: the built-in Sadid Mart icon. */
    iconUrl: z.string().nullable().default(null),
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
    /** Quieter text: hints, notes, dates. */
    muted: hex,
    border: hex,
    /** Cards, the header and other white panels. */
    panel: hex,
  }),
  fonts: z.object({
    display: z.enum(fontKeys),
    body: z.enum(fontKeys),
    bangla: z.enum(fontKeys),
  }),
  contact: z.object({
    phone: z.string(),
    whatsapp: z.string(),
    /** Optional: empty hides the email line in the footer. */
    email: z.union([z.literal(""), z.string().email()]),
    address: z.string(),
    hours: z.string(),
  }),
  social: z.object({
    facebook: z.string().url().nullable(),
    instagram: z.string().url().nullable(),
    youtube: z.string().url().nullable(),
    tiktok: z.string().url().nullable(),
    /** Messenger chat link such as https://m.me/yourpage, shown on product pages. */
    messenger: z.string().url().nullable().default(null),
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
  about: "Your one-stop shop for all your needs. Quality products at affordable prices.",
  // The owner asked for this one to be left out of the footer (Dec 2026). Editable in Settings.
  footerHiddenCategories: ["health-personal-care"],
  customerMemory: true,
  logo: { wordmarkUrl: null, markUrl: null, iconUrl: null, alt: "Sadid Mart" },
  colors: {
    // Premium palette: deep emerald with antique gold, on a soft pearl surface.
    primary: "#0B4A37",
    primaryForeground: "#FFFFFF",
    // Antique gold. Dark text on it (7.5:1); white would be too faint.
    accent: "#C9A14A",
    accentForeground: "#1B1606",
    surface: "#F5F4EF",
    ink: "#14201B",
    // Deep garnet for discount text and sale badges, readable on white.
    sale: "#9E2A2B",
    muted: "#5B625D",
    border: "#E7E5DD",
    panel: "#FFFFFF",
  },
  fonts: { display: "anek-bangla", body: "hind-siliguri", bangla: "hind-siliguri" },
  contact: {
    phone: "+8801346792773",
    whatsapp: "",
    email: "sadidmartbd@gmail.com",
    address: "Konapara, Demra, Dhaka",
    hours: "Every day, 10 AM to 10 PM",
  },
  social: { facebook: null, instagram: null, youtube: null, tiktok: null, messenger: null },
  seo: {
    titleTemplate: "%s | Sadid Mart",
    defaultTitle: "Sadid Mart: shop online in Bangladesh",
    defaultDescription:
      "Shop electronics, fashion, home and lifestyle products with cash on delivery and fast delivery across Bangladesh.",
    ogImageUrl: null,
  },
  currency: { code: "BDT", symbol: "৳" },
  orderNumberPrefix: "SM",
};
