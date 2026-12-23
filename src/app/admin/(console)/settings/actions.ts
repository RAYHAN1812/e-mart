"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { brandSchema, type Brand } from "@/config/brand";
import { requirePermission } from "@/lib/auth/session";
import { BRAND_CACHE_TAG, mergeBrand } from "@/lib/brand/get-brand";
import { contrastRatio } from "@/lib/brand/theme";
import { CATALOG_TAG, CONTENT_TAG } from "@/lib/catalog/queries";
import { CONTENT_CACHE_TAG } from "@/lib/content/slots";
import { integrationStatus } from "@/lib/integrations";
import { siteImage } from "@/lib/settings/image-url";
import { storagePath } from "@/lib/media";
import { removeLeftOvers, removeUnusedPictures, uploadsIn } from "@/lib/stored-media";
import { saveSettings, STALE_TEXT } from "@/lib/settings/write";
import { parseVersions } from "@/lib/settings/versions";
import { STORE_STATUS_KEY, STORE_STATUS_TAG, storeStatusSchema } from "@/lib/store-status/status";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { TRACKING_TAG } from "@/lib/tracking/config";
import { TYPOGRAPHY_CACHE_TAG } from "@/lib/typography/catalog";
import { UI_CACHE_TAG } from "@/lib/ui-settings/defaults";

export type SettingsState = { ok?: string; error?: string };
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const url = (v: string) => v || null;
const PAGE = "/admin/settings";

/** Saves one form's part of the brand row. Everything the form doesn't show stays exactly as it was. */
async function saveBrand(f: FormData, change: (b: Brand) => Brand, ok: string): Promise<SettingsState> {
  await requirePermission("settings.write");
  let problem = "";
  let before: (string | null)[] = [];
  const error = await saveSettings(f.get("versions"), {
    brand: {
      isPublic: true,
      value: (current: unknown) => {
        const now = mergeBrand((current as Partial<Brand>) ?? null);
        before = [now.logo.wordmarkUrl, now.logo.markUrl, now.logo.iconUrl, now.seo.ogImageUrl];
        const parsed = brandSchema.safeParse(change(now));
        if (parsed.success) return parsed.data;
        const i = parsed.error.issues[0];
        problem = `${i?.path.join(" ")}: ${i?.message}`;
        return current;
      },
    },
  });
  if (problem) return { error: problem };
  if (error) return { error };
  await removeUnusedPictures("site", [
    ...uploadsIn("site", f.getAll("uploaded")),
    ...before.map((u) => u && storagePath(u, "site-media")),
  ]);
  updateTag(BRAND_CACHE_TAG);
  revalidatePath(PAGE);
  return { ok };
}

export async function saveGeneralSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  const [wordmark, mark, icon] = ["wordmarkUrl", "markUrl", "iconUrl"].map((k) => siteImage(s(f, k)));
  if (!wordmark.ok || !mark.ok || !icon.ok) return { error: "Upload the pictures here instead of linking to them." };
  const name = s(f, "name");
  return saveBrand(
    f,
    (b) => ({
      ...b,
      name,
      legalName: s(f, "legalName") || name,
      tagline: s(f, "tagline"),
      logo: { ...b.logo, wordmarkUrl: wordmark.url, markUrl: mark.url, iconUrl: icon.url, alt: name || b.logo.alt },
      contact: {
        phone: s(f, "phone"),
        whatsapp: s(f, "whatsapp"),
        email: s(f, "email"),
        address: s(f, "address"),
        hours: s(f, "hours"),
      },
      social: {
        facebook: url(s(f, "facebook")),
        instagram: url(s(f, "instagram")),
        youtube: url(s(f, "youtube")),
        tiktok: url(s(f, "tiktok")),
        messenger: url(s(f, "messenger")),
      },
      seo: { ...b.seo, titleTemplate: `%s | ${name.replaceAll("%s", "")}` },
    }),
    "Store details saved.",
  );
}

export async function saveThemeSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  const colors = { primary: s(f, "primary"), accent: s(f, "accent"), surface: s(f, "surface"), sale: s(f, "sale") };
  const hex = /^#[0-9a-f]{6}$/i;
  if (!Object.values(colors).every((c) => hex.test(c))) return { error: "Pick each colour from the colour box." };
  if (contrastRatio(colors.primary, "#FFFFFF") < 4.5)
    return { error: "The main colour is too light for white text. Choose a darker shade." };
  if (contrastRatio(colors.sale, "#FFFFFF") < 4.5)
    return { error: "The sale colour is too light for white text. Choose a darker shade." };
  return saveBrand(
    f,
    (b) => ({
      ...b,
      about: s(f, "about").slice(0, 300),
      footerHiddenCategories: s(f, "footerHiddenCategories")
        .split(",")
        .map((x) => x.trim().toLowerCase())
        .filter(Boolean)
        .slice(0, 50),
      colors: { ...b.colors, ...colors },
    }),
    "Theme, header and footer saved.",
  );
}

export async function saveSeoSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  const image = siteImage(s(f, "ogImageUrl"));
  if (!image.ok) return { error: "Upload the share picture here instead of linking to it." };
  if (!s(f, "defaultTitle")) return { error: "Add a homepage title." };
  return saveBrand(
    f,
    (b) => ({
      ...b,
      seo: {
        ...b.seo,
        defaultTitle: s(f, "defaultTitle").slice(0, 120),
        defaultDescription: s(f, "defaultDescription"),
        ogImageUrl: image.url,
      },
    }),
    "Search settings saved.",
  );
}

export async function saveCustomerMemory(_: SettingsState, f: FormData): Promise<SettingsState> {
  return saveBrand(f, (b) => ({ ...b, customerMemory: f.get("customerMemory") === "on" }), "Saved.");
}

export async function savePaymentSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const ready = integrationStatus().payments;
  const methods = Object.fromEntries(
    (Object.keys(ready) as (keyof typeof ready)[]).map((m) => [m, f.get(m) === "on" && ready[m]]),
  );
  if (!Object.values(methods).some(Boolean)) return { error: "Keep at least one payment method on." };
  const number = (k: string) => (s(f, k) === "" ? NaN : Number(s(f, k)));
  const tax = z.number().min(0).max(25).safeParse(number("vat"));
  const maxCod = z.number().int().min(0).max(10_000_000).safeParse(number("max_cod"));
  if (!tax.success || !maxCod.success)
    return { error: "Check the VAT rate (0 to 25) and the cash on delivery limit (whole taka)." };
  const error = await saveSettings(f.get("versions"), {
    "checkout.payment_methods": { value: methods, isPublic: true },
    "checkout.tax": {
      value: { rate_bps: Math.round(tax.data * 100), inclusive: f.get("vat_inclusive") === "on" },
      isPublic: true,
    },
    "checkout.rules": {
      value: (now: unknown) => ({ ...(now as object), max_cod_total: maxCod.data * 100 }),
      isPublic: true,
    },
  });
  if (error) return { error };
  updateTag(CATALOG_TAG);
  revalidatePath(PAGE);
  return { ok: "Checkout settings saved." };
}

const zoneRow = z
  .object({
    name: z.string().min(1).max(60),
    base_fee: z.number().min(0).max(10000),
    free: z.number().positive().max(10_000_000).nullable(),
    min_days: z.number().int().min(0).max(30),
    max_days: z.number().int().min(0).max(60),
  })
  .refine((z) => z.max_days >= z.min_days);

export async function saveZones(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const opened = parseVersions(f.get("versions"));
  const ids = z.array(z.string().uuid()).min(1).max(50).safeParse(f.getAll("zone").map(String));
  if (!ids.success) return { error: "Reload the page and try again." };
  const number = (k: string) => (s(f, k) === "" ? NaN : Number(s(f, k)));
  // Every row is checked before anything is written, so a typo in one zone can't leave the others half saved.
  const rows: { id: string; data: z.infer<typeof zoneRow> }[] = [];
  for (const id of ids.data) {
    const row = zoneRow.safeParse({
      name: s(f, `name-${id}`),
      base_fee: number(`fee-${id}`),
      free: s(f, `free-${id}`) === "" ? null : number(`free-${id}`),
      min_days: number(`min-${id}`),
      max_days: number(`max-${id}`),
    });
    if (!row.success)
      return {
        error: "Check the names, delivery charges and days. The longest time can't be shorter than the shortest.",
      };
    rows.push({ id, data: row.data });
  }
  const db = await createSupabaseServerClient();
  const { data: now, error: readError } = await db
    .from("delivery_zones")
    .select("id, code, updated_at")
    .in("id", ids.data);
  if (readError) return { error: "Couldn't save delivery charges. Try again." };
  if (rows.some((r) => now?.find((n) => n.id === r.id)?.updated_at !== opened[r.id])) return { error: STALE_TEXT };
  const main = (now ?? []).filter((z) => z.code === "dhaka_city" || z.code === "outside_dhaka");
  if (main.length && !main.some((z) => f.get(`active-${z.id}`) === "on"))
    return {
      error: "Keep delivery on inside or outside Dhaka, or nobody can order. To stop all orders, pause the shop.",
    };
  for (const { id, data } of rows) {
    const { data: done, error } = await db
      .from("delivery_zones")
      .update({
        name: data.name,
        base_fee: Math.round(data.base_fee * 100),
        free_shipping_threshold: data.free ? Math.round(data.free * 100) : null,
        min_days: data.min_days,
        max_days: data.max_days,
        is_active: f.get(`active-${id}`) === "on",
      })
      .eq("id", id)
      .eq("updated_at", opened[id])
      .select("id");
    if (error) return { error: "Couldn't save delivery charges. Try again." };
    if (!done?.length) return { error: STALE_TEXT };
  }
  updateTag(CATALOG_TAG);
  revalidatePath(PAGE);
  return { ok: "Delivery charges saved." };
}

/** Pauses or reopens ordering for the whole shop. Super Admins only; the database enforces the same rule. */
export async function saveStoreStatus(_: SettingsState, f: FormData): Promise<SettingsState> {
  const ctx = await requirePermission("settings.write");
  if (ctx.role !== "super_admin") return { error: "Only a Super Admin can pause or reopen ordering." };
  const parsed = storeStatusSchema.safeParse({
    ordersPaused: f.get("ordersPaused") === "on",
    message: s(f, "message"),
  });
  if (!parsed.success) return { error: "Keep the message under 300 characters." };
  const error = await saveSettings(f.get("versions"), { [STORE_STATUS_KEY]: { value: parsed.data, isPublic: true } });
  if (error) return { error };
  updateTag(STORE_STATUS_TAG);
  revalidatePath(PAGE);
  return { ok: parsed.data.ordersPaused ? "New orders are paused now." : "The shop is taking orders." };
}

/** Clears the saved copies of storefront pages, so the next visitor gets everything fresh from the database. */
export async function refreshStorefront(): Promise<SettingsState> {
  await requirePermission("settings.write");
  for (const tag of [
    CATALOG_TAG,
    CONTENT_TAG,
    BRAND_CACHE_TAG,
    UI_CACHE_TAG,
    TYPOGRAPHY_CACHE_TAG,
    CONTENT_CACHE_TAG,
    TRACKING_TAG,
    STORE_STATUS_TAG,
  ])
    updateTag(tag);
  return { ok: "Done. The next visit to each page loads fresh data." };
}

/** Signs this staff member out everywhere except the browser they are using now. */
export async function deleteUnusedPictures(): Promise<SettingsState> {
  const { userId } = await requirePermission("settings.write");
  const done = await removeLeftOvers(userId);
  revalidatePath(PAGE);
  return done
    ? { ok: `Deleted: ${done}.` }
    : { error: "Not every picture could be deleted. The list shows what is left; try again in a minute." };
}

export async function signOutOtherDevices(): Promise<SettingsState> {
  await requirePermission("settings.read");
  const db = await createSupabaseServerClient();
  const { error } = await db.auth.signOut({ scope: "others" });
  return error
    ? { error: "Couldn't sign out the other devices. Try again." }
    : { ok: "Your other devices are signed out. They may stay open for up to an hour until their session ends." };
}
