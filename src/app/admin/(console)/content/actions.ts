"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { CONTENT_TAG } from "@/lib/catalog/queries";
import { textToBlocks } from "@/lib/content/blocks";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { checkImage } from "@/lib/uploads";

export type ContentState = { ok?: string; error?: string };
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const on = z.preprocess((v) => v === "on", z.boolean());

export async function savePage(_: ContentState, form: FormData): Promise<ContentState> {
  const ctx = await requirePermission("content.write");
  const parsed = z
    .object({
      slug: z.string().min(1).max(80),
      title: z.string().trim().min(1).max(120),
      body: z.string().max(50000),
      seo_title: opt(70),
      seo_description: opt(170),
      is_published: on,
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { slug, body, ...rest } = parsed.data;
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("pages")
    .update({
      ...rest,
      body: textToBlocks(body),
      updated_by: ctx.userId,
      published_at: rest.is_published ? new Date().toISOString() : null,
    })
    .eq("slug", slug);
  if (error) return { error: "Couldn't save the page." };
  updateTag(`page:${slug}`);
  updateTag(CONTENT_TAG);
  return { ok: "Page saved." };
}

const bannerSchema = z.object({
  id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  placement: z.enum(["hero", "promo_strip", "category", "popup"]),
  title: z.string().trim().min(1, "Give the banner a title").max(120),
  subtitle: opt(200),
  image_path: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) =>
        !v ||
        /^https:\/\/[^\s]+$/.test(v) ||
        /^\/[A-Za-z0-9/_.-]+$/.test(v) ||
        /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)*$/.test(v),
      "Use an uploaded photo, a site path like /samples/hero.jpg, or an https:// link",
    ),
  link_url: z
    .string()
    .trim()
    .max(300)
    .refine(
      (v) => !v || (v.startsWith("/") && !v.startsWith("//") && !v.includes("\\")) || /^https:\/\/[^\s]+$/.test(v),
      "Links start with / or https://",
    )
    .transform((v) => v || null),
  cta_label: opt(40),
  position: z.coerce.number().int().min(0).max(1000),
  starts_at: z.string().transform((v) => (v ? new Date(`${v}:00+06:00`).toISOString() : null)),
  ends_at: z.string().transform((v) => (v ? new Date(`${v}:00+06:00`).toISOString() : null)),
  is_active: on,
});

export async function saveBanner(_: ContentState, form: FormData): Promise<ContentState> {
  await requirePermission("content.write");
  const parsed = bannerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, ...row } = parsed.data;
  if (row.placement !== "promo_strip" && !row.image_path) return { error: "This banner needs an image." };
  const db = await createSupabaseServerClient();
  const { error } = id
    ? await db
        .from("banners")
        .update({ ...row, image_path: row.image_path || "" })
        .eq("id", id)
    : await db.from("banners").insert({ ...row, image_path: row.image_path || "" });
  if (error)
    return {
      error: error.message.includes("ends_at") ? "The end must be after the start." : "Couldn't save the banner.",
    };
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "Banner saved." };
}

export async function deleteBanner(form: FormData) {
  await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  await db
    .from("banners")
    .delete()
    .eq("id", z.string().uuid().parse(form.get("id")));
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
}

/** Section texts the admin can change, with their length limits. */
const textKeys: Record<string, Record<string, number>> = {
  trust: Object.fromEntries(
    [1, 2, 3, 4].flatMap((n) => [
      [`item${n}_title`, 80],
      [`item${n}_text`, 300],
    ]),
  ),
  newsletter: { text: 300 },
  social: { text: 300 },
};

/** Saves homepage section order, visibility, titles and texts together. */
export async function saveSections(_: ContentState, form: FormData): Promise<ContentState> {
  await requirePermission("content.write");
  const ids = form
    .getAll("id")
    .map(String)
    .filter((id) => z.string().uuid().safeParse(id).success);
  const db = await createSupabaseServerClient();
  const { data: rows } = await db.from("homepage_sections").select("id, kind, config").in("id", ids);
  const byId = new Map(
    (rows ?? []).map((r) => [r.id as string, r as { kind: string; config: Record<string, unknown> }]),
  );
  for (const [i, id] of ids.entries()) {
    const row = byId.get(id);
    if (!row) continue;
    const title = String(form.get(`title-${id}`) ?? "")
      .trim()
      .slice(0, 80);
    const update: Record<string, unknown> = {
      position: i + 1,
      is_active: form.get(`active-${id}`) === "on",
      title: title || null,
    };
    const keys = textKeys[row.kind];
    if (keys) {
      const config = { ...(row.config ?? {}) };
      for (const [key, max] of Object.entries(keys)) {
        const v = form.get(`cfg-${id}-${key}`);
        if (typeof v !== "string") continue;
        const clean = v.trim().slice(0, max);
        if (clean) config[key] = clean;
        else delete config[key];
      }
      update.config = config;
    }
    const { error } = await db.from("homepage_sections").update(update).eq("id", id);
    if (error) return { error: "Couldn't save the homepage layout." };
  }
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "Homepage updated." };
}

const sectionKinds = [
  "hero",
  "categories",
  "flash_sale",
  "featured",
  "best_sellers",
  "new_arrivals",
  "trending",
  "promo",
  "recommended",
  "testimonials",
  "trust",
  "newsletter",
  "product_list",
  "all_products",
  "social",
] as const;
const sorts = ["newest", "best", "price_asc", "price_desc", "rating", "discount"] as const;

/** Adds a homepage section at the end. A "product_list" section can show one category. */
export async function addSection(_: ContentState, form: FormData): Promise<ContentState> {
  await requirePermission("content.write");
  const parsed = z
    .object({
      kind: z.enum(sectionKinds, "Choose a section type"),
      title: opt(80),
      category_slug: opt(120),
      sort: z.enum(sorts).catch("newest"),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Couldn't add the section." };
  const { kind, title, category_slug, sort } = parsed.data;
  if (kind === "product_list" && !title) return { error: "Give the product list a title." };
  const db = await createSupabaseServerClient();
  const { data: last } = await db
    .from("homepage_sections")
    .select("position")
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { error } = await db.from("homepage_sections").insert({
    kind,
    title,
    position: (last?.position ?? 0) + 1,
    is_active: true,
    config: kind === "product_list" ? { category_slug, sort } : {},
  });
  if (error) return { error: "Couldn't add the section." };
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "Section added. It appears at the end of the homepage; move it up or down as needed." };
}

export async function deleteSection(sectionId: string) {
  await requirePermission("content.write");
  const id = z.string().uuid().safeParse(sectionId);
  if (!id.success) return;
  const db = await createSupabaseServerClient();
  await db.from("homepage_sections").delete().eq("id", id.data);
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
}

/** Uploads a banner or homepage image to the site-media bucket with the staff member's own session. */
export async function uploadSiteImage(form: FormData): Promise<{ path?: string; error?: string }> {
  await requirePermission("content.write");
  const img = await checkImage(form.get("file"));
  if ("error" in img) return { error: img.error };
  const folder = form.get("folder") === "reviews" ? "reviews" : "banners";
  const path = `${folder}/${crypto.randomUUID()}.${img.ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from("site-media")
    .upload(path, img.file, { contentType: img.type, cacheControl: "31536000" });
  if (error)
    return { error: "Upload failed. File storage may not be set up yet; you can paste an image path instead." };
  return { path };
}

const testimonialSchema = z.object({
  id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  customer_name: z.string().trim().min(1, "Add the customer's name").max(80),
  location: opt(80),
  body: z.string().trim().min(1, "Add what the customer said").max(500),
  rating: z.coerce.number().int().min(1).max(5).catch(5),
  position: z.coerce.number().int().min(0).max(1000).catch(0),
  photo_path: opt(300),
  is_published: on,
});

/** Adds or edits an admin-written promotional review shown in the homepage "Customer Reviews" section. */
export async function saveTestimonial(_: ContentState, form: FormData): Promise<ContentState> {
  await requirePermission("content.write");
  const parsed = testimonialSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, ...row } = parsed.data;
  const db = await createSupabaseServerClient();
  const { error } = id
    ? await db.from("testimonials").update(row).eq("id", id)
    : await db.from("testimonials").insert(row);
  if (error) return { error: "Couldn't save the review." };
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/customer-reviews");
  return { ok: "Review saved." };
}

export async function deleteTestimonial(form: FormData) {
  await requirePermission("content.write");
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const db = await createSupabaseServerClient();
  await db.from("testimonials").delete().eq("id", id.data);
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/customer-reviews");
}

/** Publishes or unpublishes one review without opening the edit form. */
export async function setTestimonialPublished(form: FormData) {
  await requirePermission("content.write");
  const id = z.string().uuid().safeParse(form.get("id"));
  if (!id.success) return;
  const db = await createSupabaseServerClient();
  await db
    .from("testimonials")
    .update({ is_published: form.get("publish") === "1" })
    .eq("id", id.data);
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/customer-reviews");
}
