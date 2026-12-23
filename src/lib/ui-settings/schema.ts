import { z } from "zod";
import { defaultUiSettings } from "./defaults";

export * from "./defaults";

/**
 * Storefront display settings the owner edits in admin Settings (one `settings` row, key "storefront.ui").
 * Display text and colours only: prices, totals, delivery fees, stock and the 24-hour order limit
 * are decided in the database and server code, never here.
 */
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Use a colour like #006B43");
/** null means "keep the built-in look". */
const colorPair = z.object({ bg: hex, fg: hex }).nullable();
const line = (max: number) => z.string().trim().max(max);

const int = (min: number, max: number) => z.number().int().min(min).max(max);
const weight = z.union([z.literal(400), z.literal(500), z.literal(600), z.literal(700), z.literal(800)]);
const optColor = hex.nullable();
/** `sizeMobile` was added later: a look saved before it existed uses `size` on phones too, so nothing changes on its own. */
const priceLook = z.object({ size: int(10, 40), sizeMobile: int(10, 32).optional(), weight, color: optColor });

/**
 * "Product Card & Grid Customization" for the All Products catalog. Display only: nothing here
 * touches prices, stock or ordering. `null` (the stored default) keeps the built-in look.
 */
export const gridLookSchema = z.object({
  cols: z.object({
    desktop: int(2, 6),
    tablet: int(2, 4),
    mobile: z.union([z.literal(1), z.literal(2)]),
  }),
  /** Gaps in px; tablet uses the desktop gaps. */
  gap: z.object({ x: int(0, 64), y: int(0, 64), mobile: int(0, 32) }),
  title: z.object({
    family: z.enum(["default", "display", "serif"]),
    sizeDesktop: int(10, 28),
    sizeMobile: int(10, 24),
    weight,
    color: optColor,
    /** Percent of the font size, e.g. 140 = 1.4. */
    lineHeight: int(100, 200),
    align: z.enum(["left", "center", "right"]),
  }),
  price: z.object({
    regular: priceLook,
    sale: priceLook,
    original: priceLook,
    /** Tablet and desktop: on phones the price stands at the right of the name. */
    align: z.enum(["left", "center", "right"]).optional(),
  }),
  /** Added later, like every optional part here: a look saved before it existed keeps the built-in picture. */
  image: z
    .object({
      ratio: z.enum(["1/1", "4/5", "3/4", "4/3", "16/9"]),
      /** contain shows the whole picture, cover fills the box and cuts the edges. */
      fit: z.enum(["contain", "cover"]),
      padding: int(0, 24),
      radius: int(0, 32),
    })
    .optional(),
  /** The "−20%" label on the picture and "20% off" beside the price. */
  discount: z.object({ show: z.boolean(), bg: optColor, fg: optColor }).optional(),
  /** "all": the home page, categories, search and offers use this look too. Landing pages never do. */
  pages: z.enum(["products", "all"]).optional(),
  button: z.object({
    bg: optColor,
    fg: optColor,
    radius: int(0, 40),
    sizeDesktop: int(11, 22),
    sizeMobile: int(11, 20),
    weight,
    heightDesktop: int(32, 64),
    heightMobile: int(32, 64),
    padX: int(4, 40),
    padY: int(0, 20),
    /** The words on the button of All Products. Empty: the shop's own order button text. */
    label: z.string().trim().max(40).optional(),
  }),
  card: z.object({
    bg: optColor,
    border: optColor,
    borderWidth: int(0, 6),
    radius: int(0, 32),
    shadow: z.enum(["none", "soft", "medium", "strong"]),
    /** Hover transition in milliseconds. */
    transition: int(0, 600),
    padding: int(0, 32),
  }),
});
export type GridLook = z.infer<typeof gridLookSchema>;

/** Pages of this shop, or a full https, phone or mail address. Nothing else can become a link. */
const link = z.object({
  label: line(40).min(1, "write the text of every link"),
  url: z
    .string()
    .trim()
    .max(300)
    .regex(
      /^(\/(?![/\\])[^\s\\]*|https:\/\/[^\s]+|tel:[+\d]+|mailto:[^\s]+)$/,
      "start each link with / for a page of this shop, or with https://",
    ),
});
export type SiteLink = z.infer<typeof link>;
const links = z.array(link).max(10);

export const uiSettingsSchema = z.object({
  header: z.object({
    /** null keeps the shop's own colours. */
    bg: optColor,
    color: optColor,
    navBg: optColor,
    navColor: optColor,
    /** Percent of the normal size. */
    logoDesktop: int(50, 200),
    logoMobile: int(50, 160),
    /** Smallest height of the logo row in px; 0 follows its content. */
    heightDesktop: int(0, 160),
    heightMobile: int(0, 120),
    layout: z.enum(["left", "center"]),
    navAlign: z.enum(["left", "center", "right"]),
    sticky: z.boolean(),
    hidden: z.boolean(),
    search: z.boolean(),
    /** The coloured bar with categories and links on computers. */
    nav: z.boolean(),
    categories: z.boolean(),
    /** null: the links stored in navigation_items. */
    links: links.nullable(),
    /** The menu at the bottom of the screen on phones. */
    bottomMenu: z.boolean(),
  }),
  footer: z.object({
    bg: optColor,
    color: optColor,
    hidden: z.boolean(),
    quickHeading: line(40),
    quickLinks: links,
    helpHeading: line(40),
    helpLinks: links,
    categoriesHeading: line(40),
    categories: z.boolean(),
    contactHeading: line(40),
    contact: z.boolean(),
    social: z.boolean(),
    priceNote: line(120),
    /** {year} is this year in Bangladesh. */
    copyright: line(160),
  }),
  grid: gridLookSchema.nullable(),
  buttons: z.object({
    /** Size and shape of all five product page buttons; null keeps the built-in one. */
    shape: z
      .object({
        sizeDesktop: int(12, 24),
        sizeMobile: int(12, 22),
        weight,
        radius: int(0, 40),
        height: int(40, 72),
        padX: int(8, 48),
      })
      .nullable(),
    order: colorPair,
    cart: colorPair,
    whatsapp: colorPair,
    messenger: colorPair,
    call: colorPair,
    /** The order button always has a text. A blank text of any other button removes that button. */
    orderLabel: line(40).refine(Boolean, "write a text, customers order with this button"),
    cartLabel: line(40),
    callLabel: line(40),
    whatsappLabel: line(40),
    messengerLabel: line(40),
  }),
  /** Optional "delivery time" line (checkout summary, landing page order form). */
  delivery: z.object({ enabled: z.boolean() }),
  texts: z.object({
    /** Shown instead of placing a second order within 24 hours from one device. */
    deviceBlocked: line(300),
    /** {min} and {max} are the delivery days of the chosen area. */
    deliveryTime: line(160),
    thanksHeading: line(160),
    /** {number} order number, {phone} customer phone. */
    confirmMessage: line(400),
    /** {status} is the live order status. */
    statusLine: line(160),
    /** {min} and {max} are the delivery days saved on the order. */
    estimatedDelivery: line(200),
  }),
  ticker: z.object({
    /** Blank shows the announcements from admin Content; without those there is no bar. */
    text: line(400),
    color: hex.nullable(),
    bg: hex.nullable(),
    sizeDesktop: z.number().int().min(11).max(28),
    sizeMobile: z.number().int().min(10).max(24),
    bold: z.boolean(),
    align: z.enum(["left", "center", "right"]),
    scroll: z.boolean(),
    /** Seconds for one full scroll. */
    speed: z.number().int().min(10).max(180),
    showHotline: z.boolean(),
    hidden: z.boolean(),
  }),
});
export type UiSettings = z.infer<typeof uiSettingsSchema>;

/**
 * The standard thank-you texts until 23 Dec 2026. Saving any setting stored them too, so a shop that never wrote its own
 * still has them. Those shops get the standard texts of today; anything staff wrote stays.
 */
const FIRST_TEXTS = {
  thanksHeading: "ধন্যবাদ, আপনার অর্ডার গ্রহণ করা হয়েছে!",
  confirmMessage: "অর্ডার নম্বর {number}। অর্ডার নিশ্চিত করতে আমরা শীঘ্রই {phone} নম্বরে ফোন করব।",
};

/** Merges a stored row over the defaults; anything invalid falls back to the defaults. */
export function mergeUiSettings(stored: unknown): UiSettings {
  const s = (stored && typeof stored === "object" ? stored : {}) as Partial<UiSettings>;
  const merged = {
    header: { ...defaultUiSettings.header, ...s.header },
    footer: { ...defaultUiSettings.footer, ...s.footer },
    buttons: { ...defaultUiSettings.buttons, ...s.buttons },
    delivery: { ...defaultUiSettings.delivery, ...s.delivery },
    texts: { ...defaultUiSettings.texts, ...s.texts },
    ticker: { ...defaultUiSettings.ticker, ...s.ticker },
    grid: gridLookSchema.safeParse(s.grid).data ?? null,
  };
  for (const [key, first] of Object.entries(FIRST_TEXTS) as [keyof typeof FIRST_TEXTS, string][])
    if (merged.texts[key] === first) merged.texts[key] = defaultUiSettings.texts[key];
  const parsed = uiSettingsSchema.safeParse(merged);
  if (parsed.success) {
    // A blank text stays blank: the page shows nothing for it. Only the reason an order was refused is always given.
    const t = parsed.data.texts;
    t.deviceBlocked ||= defaultUiSettings.texts.deviceBlocked;
    return parsed.data;
  }
  return defaultUiSettings;
}
