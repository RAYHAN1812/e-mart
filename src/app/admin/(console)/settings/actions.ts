"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { brandSchema } from "@/config/brand";
import { requirePermission } from "@/lib/auth/session";
import { BRAND_CACHE_TAG, mergeBrand } from "@/lib/brand/get-brand";
import { contrastRatio } from "@/lib/brand/theme";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { integrationStatus } from "@/lib/integrations";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type SettingsState = { ok?: string; error?: string };
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const url = (v: string) => v || null;

async function writeSetting(key: string, value: unknown) {
  const db = await createSupabaseServerClient();
  const { error } = await db.from("settings").update({ value }).eq("key", key);
  return error;
}

export async function saveBrandSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const db = await createSupabaseServerClient();
  const { data } = await db.from("settings").select("value").eq("key", "brand").single();
  const current = mergeBrand((data?.value as never) ?? null);
  const next = {
    ...current,
    name: s(f, "name"),
    legalName: s(f, "legalName") || s(f, "name"),
    tagline: s(f, "tagline"),
    announcement: s(f, "announcement").slice(0, 400),
    about: s(f, "about").slice(0, 300),
    customerMemory: f.get("customerMemory") === "on",
    footerHiddenCategories: s(f, "footerHiddenCategories")
      .split(",")
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean)
      .slice(0, 50),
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
    seo: {
      ...current.seo,
      defaultTitle: s(f, "defaultTitle"),
      defaultDescription: s(f, "defaultDescription"),
      titleTemplate: `%s | ${s(f, "name")}`,
    },
    colors: {
      ...current.colors,
      primary: s(f, "primary"),
      accent: s(f, "accent"),
      surface: s(f, "surface"),
      sale: s(f, "sale"),
    },
  };
  const parsed = brandSchema.safeParse(next);
  if (!parsed.success)
    return { error: `${parsed.error.issues[0]?.path.join(" ")}: ${parsed.error.issues[0]?.message}` };
  const c = parsed.data.colors;
  if (contrastRatio(c.primary, c.primaryForeground) < 4.5)
    return { error: "The main colour is too light for white text. Choose a darker shade." };
  if (contrastRatio(c.sale, "#FFFFFF") < 4.5)
    return { error: "The sale colour is too light for white text. Choose a darker shade." };
  const error = await writeSetting("brand", parsed.data);
  if (error) return { error: "Couldn't save the store details." };
  updateTag(BRAND_CACHE_TAG);
  return { ok: "Store details saved." };
}

export async function savePaymentSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const ready = integrationStatus().payments;
  const methods = Object.fromEntries(
    (Object.keys(ready) as (keyof typeof ready)[]).map((m) => [m, f.get(m) === "on" && ready[m]]),
  );
  if (!Object.values(methods).some(Boolean)) return { error: "Keep at least one payment method on." };
  const tax = z.coerce.number().min(0).max(25).safeParse(f.get("vat"));
  const maxCod = z.coerce.number().int().min(0).max(10_000_000).safeParse(f.get("max_cod"));
  if (!tax.success || !maxCod.success) return { error: "Check the VAT rate and cash on delivery limit." };
  const errors = await Promise.all([
    writeSetting("checkout.payment_methods", methods),
    writeSetting("checkout.tax", { rate_bps: Math.round(tax.data * 100), inclusive: f.get("vat_inclusive") === "on" }),
    (async () => {
      const db = await createSupabaseServerClient();
      const { data } = await db.from("settings").select("value").eq("key", "checkout.rules").single();
      return writeSetting("checkout.rules", { ...(data?.value as object), max_cod_total: maxCod.data * 100 });
    })(),
  ]);
  if (errors.some(Boolean)) return { error: "Couldn't save checkout settings." };
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/settings");
  return { ok: "Checkout settings saved." };
}

export async function saveZones(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const db = await createSupabaseServerClient();
  for (const id of f.getAll("zone").map(String)) {
    const row = z
      .object({
        base_fee: z.coerce.number().min(0).max(10000),
        free: z.string().transform((v) => (v.trim() ? Number(v) : null)),
        min_days: z.coerce.number().int().min(0).max(30),
        max_days: z.coerce.number().int().min(0).max(60),
      })
      .safeParse({
        base_fee: f.get(`fee-${id}`),
        free: f.get(`free-${id}`),
        min_days: f.get(`min-${id}`),
        max_days: f.get(`max-${id}`),
      });
    if (!row.success || row.data.max_days < row.data.min_days)
      return { error: "Check the delivery charges and days. The longest time can't be shorter than the shortest." };
    const { error } = await db
      .from("delivery_zones")
      .update({
        base_fee: Math.round(row.data.base_fee * 100),
        free_shipping_threshold: row.data.free ? Math.round(row.data.free * 100) : null,
        min_days: row.data.min_days,
        max_days: row.data.max_days,
        is_active: f.get(`active-${id}`) === "on",
      })
      .eq("id", id);
    if (error) return { error: "Couldn't save delivery charges. The default zone must stay active." };
  }
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/settings");
  return { ok: "Delivery charges saved." };
}

export async function saveNotificationSettings(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const list = (k: string) =>
    s(f, k)
      .split(/[\s,]+/)
      .filter(Boolean);
  const emails = z.array(z.string().email()).max(10);
  const value = {
    new_order_emails: list("new_order"),
    low_stock_emails: list("low_stock"),
    daily_report_emails: list("daily_report"),
  };
  if (!Object.values(value).every((v) => emails.safeParse(v).success))
    return { error: "One of the email addresses isn't valid." };
  const error = await writeSetting("notifications.staff", value);
  return error ? { error: "Couldn't save." } : { ok: "Notification emails saved." };
}
