"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand/get-brand";
import { contrastRatio } from "@/lib/brand/theme";
import { saveSettings } from "@/lib/settings/write";
import {
  BUTTON_KEYS,
  BUTTON_META,
  defaultButton,
  UI_CACHE_TAG,
  UI_SETTINGS_KEY,
  mergeUiSettings,
  gridLookSchema,
  uiSettingsSchema,
  type UiSettings,
} from "@/lib/ui-settings/schema";
import type { SettingsState } from "./actions";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(s(f, k));

/** Saves one form's part of the storefront display settings; the other parts stay as they are. */
async function saveUi(f: FormData, part: Record<string, unknown>, ok: string): Promise<SettingsState> {
  const merge = (now: unknown) => ({ ...mergeUiSettings(now ?? null), ...part }) as UiSettings;
  // Checked against the built-in settings first: a value that isn't allowed is refused with a reason, never replaced.
  const parsed = uiSettingsSchema.safeParse(merge(null));
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${i?.path.join(" › ")}: ${i?.message}` };
  }
  const error = await saveSettings(f.get("versions"), {
    [UI_SETTINGS_KEY]: { value: (now: unknown) => mergeUiSettings(merge(now)), isPublic: true },
  });
  if (error) return { error };
  updateTag(UI_CACHE_TAG);
  revalidatePath("/admin/settings");
  return { ok };
}

/** Product button colours and the top announcement bar. */
export async function saveLookSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const buttons: Record<string, unknown> = {
    orderLabel: s(f, "orderLabel"),
    cartLabel: s(f, "cartLabel"),
    callLabel: s(f, "callLabel"),
    whatsappLabel: s(f, "whatsappLabel"),
    messengerLabel: s(f, "messengerLabel"),
  };
  for (const k of BUTTON_KEYS) {
    const pair = f.get(`${k}_default`) === "on" ? null : { bg: s(f, `${k}_bg`), fg: s(f, `${k}_fg`) };
    if (pair && contrastRatio(pair.bg, pair.fg) < 3)
      return {
        error: `${BUTTON_META[k].label}: the text colour is too close to the button colour. Pick colours with more contrast.`,
      };
    buttons[k] = pair;
  }
  const own = f.get("ticker_default") !== "on";
  const bg = own ? s(f, "ticker_bg") : null;
  const color = own ? s(f, "ticker_color") : null;
  if (bg && color && contrastRatio(bg, color) < 3)
    return {
      error: "Announcement bar: the text colour is too close to the background. Pick colours with more contrast.",
    };
  return saveUi(
    f,
    {
      buttons,
      ticker: {
        text: s(f, "ticker_text"),
        color,
        bg,
        sizeDesktop: num(f, "ticker_size_desktop"),
        sizeMobile: num(f, "ticker_size_mobile"),
        bold: f.get("ticker_bold") === "on",
        align: s(f, "ticker_align"),
        scroll: f.get("ticker_scroll") === "on",
        speed: num(f, "ticker_speed"),
        showHotline: f.get("ticker_hotline") === "on",
        hidden: f.get("ticker_hidden") === "on",
      },
    },
    "Saved. The storefront shows the new settings now.",
  );
}

/** Order, delivery and confirmation wording. */
export async function saveMessageSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  return saveUi(
    f,
    {
      delivery: { enabled: f.get("delivery_enabled") === "on" },
      texts: {
        deviceBlocked: s(f, "deviceBlocked"),
        deliveryTime: s(f, "deliveryTime"),
        thanksHeading: s(f, "thanksHeading"),
        confirmMessage: s(f, "confirmMessage"),
        statusLine: s(f, "statusLine"),
        estimatedDelivery: s(f, "estimatedDelivery"),
      },
    },
    "Messages saved. The storefront shows them now.",
  );
}

/** Saves the Product Card & Grid look for the All Products catalog (display only, validated here). */
export async function saveGridSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  let raw: unknown;
  try {
    raw = JSON.parse(String(f.get("look") ?? ""));
  } catch {
    return { error: "These settings could not be read. Reload the page and try again." };
  }
  const parsed = gridLookSchema.safeParse(raw);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${i?.path.join(" › ")}: ${i?.message}` };
  }
  const b = parsed.data.button;
  // One colour can be left at its default: what counts is what the shopper sees.
  const standard = defaultButton("order", (await getBrand()).colors);
  if ((b.bg || b.fg) && contrastRatio(b.bg ?? standard.bg, b.fg ?? standard.fg) < 3)
    return {
      error: "Order button: the text colour is too close to the button colour. Pick colours with more contrast.",
    };
  return saveUi(f, { grid: parsed.data }, "Saved. The All Products page shows the new look now.");
}

/** Goes back to the built-in card and grid look. */
export async function resetGridSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  return saveUi(f, { grid: null }, "Reset to the built-in look.");
}
