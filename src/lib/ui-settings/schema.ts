import { z } from "zod";
import { BUTTON_KEYS, defaultUiSettings } from "./defaults";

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
const priceLook = z.object({ size: int(10, 40), weight, color: optColor });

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
  price: z.object({ regular: priceLook, sale: priceLook, original: priceLook }),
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

export const uiSettingsSchema = z.object({
  grid: gridLookSchema.nullable(),
  buttons: z.object({
    order: colorPair,
    cart: colorPair,
    whatsapp: colorPair,
    messenger: colorPair,
    call: colorPair,
    callLabel: line(40),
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
    /** Blank keeps the text from admin Content (or the built-in welcome line). */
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

/** Texts the owner may leave empty; an empty one is simply not shown. */
const OPTIONAL_TEXTS: string[] = ["deliveryTime", "statusLine", "estimatedDelivery"];

/** Merges a stored row over the defaults; anything invalid falls back to the defaults. */
export function mergeUiSettings(stored: unknown): UiSettings {
  const s = (stored && typeof stored === "object" ? stored : {}) as Partial<UiSettings>;
  const merged = {
    buttons: { ...defaultUiSettings.buttons, ...s.buttons },
    delivery: { ...defaultUiSettings.delivery, ...s.delivery },
    texts: { ...defaultUiSettings.texts, ...s.texts },
    ticker: { ...defaultUiSettings.ticker, ...s.ticker },
    grid: gridLookSchema.safeParse(s.grid).data ?? null,
  };
  const parsed = uiSettingsSchema.safeParse(merged);
  if (parsed.success) {
    // A blank text box means "use the default wording".
    const t = parsed.data.texts;
    // Blank delivery time, status line and estimated delivery lines are hidden; every other blank text uses the default wording.
    for (const k of Object.keys(t) as (keyof typeof t)[])
      if (!t[k] && !OPTIONAL_TEXTS.includes(k)) t[k] = defaultUiSettings.texts[k];
    if (!parsed.data.buttons.callLabel) parsed.data.buttons.callLabel = defaultUiSettings.buttons.callLabel;
    return parsed.data;
  }
  return defaultUiSettings;
}
