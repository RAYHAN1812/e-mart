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

export const uiSettingsSchema = z.object({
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

/** Merges a stored row over the defaults; anything invalid falls back to the defaults. */
export function mergeUiSettings(stored: unknown): UiSettings {
  const s = (stored && typeof stored === "object" ? stored : {}) as Partial<UiSettings>;
  const merged = {
    buttons: { ...defaultUiSettings.buttons, ...s.buttons },
    delivery: { ...defaultUiSettings.delivery, ...s.delivery },
    texts: { ...defaultUiSettings.texts, ...s.texts },
    ticker: { ...defaultUiSettings.ticker, ...s.ticker },
  };
  const parsed = uiSettingsSchema.safeParse(merged);
  if (parsed.success) {
    // A blank text box means "use the default wording".
    const t = parsed.data.texts;
    // A blank delivery time hides the line; every other blank text uses the default wording.
    for (const k of Object.keys(t) as (keyof typeof t)[])
      if (!t[k] && k !== "deliveryTime") t[k] = defaultUiSettings.texts[k];
    if (!parsed.data.buttons.callLabel) parsed.data.buttons.callLabel = defaultUiSettings.buttons.callLabel;
    return parsed.data;
  }
  return defaultUiSettings;
}
