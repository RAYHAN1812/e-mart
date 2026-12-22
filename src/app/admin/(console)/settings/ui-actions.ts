"use server";
import { revalidatePath, updateTag } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { contrastRatio } from "@/lib/brand/theme";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  BUTTON_KEYS,
  BUTTON_META,
  UI_CACHE_TAG,
  UI_SETTINGS_KEY,
  mergeUiSettings,
  gridLookSchema,
  uiSettingsSchema,
} from "@/lib/ui-settings/schema";
import type { SettingsState } from "./actions";

const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const num = (f: FormData, k: string) => Number(s(f, k));

/** Saves the storefront display settings: button colours, messages and the top announcement bar. */
export async function saveUiSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const buttons: Record<string, unknown> = { callLabel: s(f, "callLabel") };
  for (const k of BUTTON_KEYS) {
    buttons[k] = f.get(`${k}_default`) === "on" ? null : { bg: s(f, `${k}_bg`), fg: s(f, `${k}_fg`) };
  }
  // The Product Card & Grid look has its own form; keep whatever is saved.
  const db0 = await createSupabaseServerClient();
  const { data: current } = await db0.from("settings").select("value").eq("key", UI_SETTINGS_KEY).maybeSingle();
  const grid = mergeUiSettings(current?.value ?? null).grid;
  const tickerBg = s(f, "ticker_bg");
  const tickerColor = s(f, "ticker_color");
  const candidate = {
    grid,
    buttons,
    delivery: { enabled: f.get("delivery_enabled") === "on" },
    texts: {
      deviceBlocked: s(f, "deviceBlocked"),
      deliveryTime: s(f, "deliveryTime"),
      thanksHeading: s(f, "thanksHeading"),
      confirmMessage: s(f, "confirmMessage"),
      statusLine: s(f, "statusLine"),
      estimatedDelivery: s(f, "estimatedDelivery"),
    },
    ticker: {
      text: s(f, "ticker_text"),
      color: f.get("ticker_default") === "on" ? null : tickerColor,
      bg: f.get("ticker_default") === "on" ? null : tickerBg,
      sizeDesktop: num(f, "ticker_size_desktop"),
      sizeMobile: num(f, "ticker_size_mobile"),
      bold: f.get("ticker_bold") === "on",
      align: s(f, "ticker_align"),
      scroll: f.get("ticker_scroll") === "on",
      speed: num(f, "ticker_speed"),
      showHotline: f.get("ticker_hotline") === "on",
      hidden: f.get("ticker_hidden") === "on",
    },
  };
  const parsed = uiSettingsSchema.safeParse(candidate);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { error: `${i?.path.join(" › ")}: ${i?.message}` };
  }
  const v = parsed.data;
  for (const k of BUTTON_KEYS) {
    const pair = v.buttons[k];
    if (pair && contrastRatio(pair.bg, pair.fg) < 3)
      return {
        error: `${BUTTON_META[k].label}: the text colour is too close to the button colour. Pick colours with more contrast.`,
      };
  }
  if (v.ticker.bg && v.ticker.color && contrastRatio(v.ticker.bg, v.ticker.color) < 3)
    return {
      error: "Announcement bar: the text colour is too close to the background. Pick colours with more contrast.",
    };
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("settings")
    .upsert({ key: UI_SETTINGS_KEY, value: mergeUiSettings(v), is_public: true }, { onConflict: "key" });
  if (error) return { error: "Couldn't save these settings." };
  updateTag(UI_CACHE_TAG);
  revalidatePath("/admin/settings");
  return { ok: "Saved. The storefront shows the new settings now." };
}

async function writeGrid(grid: unknown): Promise<SettingsState> {
  const db = await createSupabaseServerClient();
  const { data: current } = await db.from("settings").select("value").eq("key", UI_SETTINGS_KEY).maybeSingle();
  const next = mergeUiSettings({ ...mergeUiSettings(current?.value ?? null), grid });
  const { error } = await db
    .from("settings")
    .upsert({ key: UI_SETTINGS_KEY, value: next, is_public: true }, { onConflict: "key" });
  if (error) return { error: "Couldn't save these settings." };
  updateTag(UI_CACHE_TAG);
  revalidatePath("/admin/settings");
  revalidatePath("/products");
  return { ok: grid ? "Saved. The All Products page shows the new look now." : "Reset to the built-in look." };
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
  if (b.bg && b.fg && contrastRatio(b.bg, b.fg) < 3)
    return {
      error: "Order button: the text colour is too close to the button colour. Pick colours with more contrast.",
    };
  return writeGrid(parsed.data);
}

/** Goes back to the built-in card and grid look. */
export async function resetGridSettings(): Promise<SettingsState> {
  await requirePermission("settings.write");
  return writeGrid(null);
}
