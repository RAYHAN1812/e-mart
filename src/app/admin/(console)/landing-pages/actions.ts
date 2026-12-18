"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { landingConfigSchema, type LandingConfig } from "@/lib/landing/config";
import { stripRichText } from "@/lib/landing/rich-text";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkImage } from "@/lib/uploads";

export type LandingSaveState = { ok?: string; error?: string; id?: string; slug?: string };

const faqItemSchema = z.object({
  q: z.string().trim().min(1).max(300),
  a: z.string().trim().min(1).max(1500),
});

const landingSaveSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  product_id: z.string().uuid("Choose a product"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use only lowercase English letters, numbers and - for the link")
    .max(80),
  title: z.string().trim().min(2, "Enter a page title").max(120),
  headline: z.string().trim().max(200).optional().default(""),
  subheadline: z.string().trim().max(400).optional().default(""),
  hero_image_path: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) =>
        !v ||
        /^https:\/\/[^\s]+$/.test(v) ||
        /^\/(?!\/)[A-Za-z0-9/_.-]+$/.test(v) ||
        /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)*$/.test(v),
      "Use an uploaded banner, a site path like /samples/hero.jpg, or an https:// link",
    )
    .optional()
    .default(""),
  video_url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || v.startsWith("https://"), "Video link must start with https://")
    .optional()
    .default(""),
  offer_text: z.string().trim().max(200).optional().default(""),
  offer_ends_at: z.string().trim().max(40).optional().default(""),
  cta_label: z.string().trim().min(2, "Enter button text").max(40),
  show_reviews: z.boolean().default(true),
  is_published: z.boolean().default(false),
  faqs: z.array(faqItemSchema).max(20).default([]),
  config: landingConfigSchema,
});

export type LandingSaveInput = z.infer<typeof landingSaveSchema>;

export async function saveLandingPageConfig(input: LandingSaveInput): Promise<LandingSaveState> {
  const ctx = await requirePermission("marketing.write");
  const parsed = landingSaveSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form fields." };
  const v = parsed.data;

  // Derive clean plain-text headline & subheadline from rich text editors for SEO & legacy columns.
  const plainHeadline = (stripRichText(v.config.hero.title_html) || v.headline).trim().slice(0, 200);
  if (plainHeadline.length < 2) {
    return { error: "Enter a Hero Title (at least 2 characters)." };
  }
  const plainSub = (stripRichText(v.config.hero.subtitle_html) || v.subheadline).trim().slice(0, 400);

  // Sync legacy benefits list from feature titles.
  const benefits = v.config.features.items
    .map((f) => f.title.trim())
    .filter(Boolean)
    .slice(0, 20);

  // Validate countdown timestamp when fixed mode is enabled.
  let offerEndsIso: string | null = null;
  if (v.offer_ends_at) {
    const dt = new Date(`${v.offer_ends_at}:00+06:00`);
    if (Number.isNaN(dt.getTime())) return { error: "The countdown end time is not valid." };
    offerEndsIso = dt.toISOString();
  }

  const row = {
    product_id: v.product_id,
    slug: v.slug,
    title: v.title,
    headline: plainHeadline,
    subheadline: plainSub || null,
    hero_image_path: v.hero_image_path || null,
    video_url: v.video_url || null,
    benefits,
    faqs: v.faqs,
    offer_text: v.offer_text || null,
    offer_ends_at: offerEndsIso,
    cta_label: v.cta_label,
    show_reviews: v.show_reviews,
    is_published: v.is_published,
    config: v.config,
  };

  const db = await createSupabaseServerClient();
  const res = v.id
    ? await db.from("landing_pages").update(row).eq("id", v.id).select("id, slug").single()
    : await db
        .from("landing_pages")
        .insert({ ...row, created_by: ctx.userId })
        .select("id, slug")
        .single();

  if (res.error) {
    if (res.error.code === "23505") return { error: "This page link (/lp/...) is already used. Choose another." };
    if (res.error.message.includes("config")) {
      return {
        error:
          "Database update required: apply migration 20261219000200_landing_page_builder.sql to save the new builder settings.",
      };
    }
    return { error: "Couldn't save the landing page." };
  }

  updateTag(`landing:${res.data.slug}`);
  if (v.slug !== res.data.slug) updateTag(`landing:${v.slug}`);
  return { ok: "Landing page saved.", id: res.data.id, slug: res.data.slug };
}

/** Uploads a banner or showcase image to site-media/landing-pages/ after sniffing real image bytes. */
export async function uploadLandingImage(form: FormData): Promise<{ path?: string; error?: string }> {
  await requirePermission("marketing.write");
  const img = await checkImage(form.get("file"));
  if ("error" in img) return { error: img.error };
  const path = `landing-pages/${crypto.randomUUID()}.${img.ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from("site-media")
    .upload(path, img.file, { contentType: img.type, cacheControl: "31536000" });
  if (error) {
    return { error: "Upload failed. File storage may not be set up yet; you can paste an image URL instead." };
  }
  return { path };
}

/** Duplicates an existing landing page as a draft with a unique slug. */
export async function duplicateLandingPage(form: FormData) {
  const ctx = await requirePermission("marketing.write");
  const id = z.string().uuid().parse(form.get("id"));
  const db = await createSupabaseServerClient();
  const { data: src } = await db.from("landing_pages").select("*").eq("id", id).maybeSingle();
  if (!src) redirect("/admin/landing-pages");

  const suffix = crypto.randomUUID().slice(0, 6);
  const newSlug = `${String(src.slug).slice(0, 70)}-${suffix}`;
  const insertRow: Record<string, unknown> = {
    product_id: src.product_id,
    slug: newSlug,
    title: `${String(src.title).slice(0, 110)} (Copy)`,
    headline: src.headline,
    subheadline: src.subheadline,
    hero_image_path: src.hero_image_path,
    video_url: src.video_url,
    benefits: src.benefits,
    faqs: src.faqs,
    offer_text: src.offer_text,
    offer_ends_at: src.offer_ends_at,
    cta_label: src.cta_label,
    show_reviews: src.show_reviews,
    is_published: false,
    created_by: ctx.userId,
  };
  if ("config" in src) {
    insertRow.config = (src.config ?? {}) as LandingConfig;
  }
  const { data: created } = await db.from("landing_pages").insert(insertRow).select("id").maybeSingle();
  if (created?.id) redirect(`/admin/landing-pages/${created.id}`);
  redirect("/admin/landing-pages");
}

export async function deleteLandingPage(form: FormData) {
  await requirePermission("marketing.write");
  const id = z.string().uuid().parse(form.get("id"));
  const db = await createSupabaseServerClient();
  const { data } = await db.from("landing_pages").delete().eq("id", id).select("slug").maybeSingle();
  if (data?.slug) updateTag(`landing:${data.slug}`);
  redirect("/admin/landing-pages");
}
