"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { CONTENT_TAG } from "@/lib/catalog/queries";
import { textToBlocks } from "@/lib/content/blocks";
import { createSupabaseServerClient } from "@/lib/supabase/server";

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
  if (error) return { error: "পাতাটি সংরক্ষণ করা যায়নি।" };
  updateTag(`page:${slug}`);
  updateTag(CONTENT_TAG);
  return { ok: "পাতা সংরক্ষণ হয়েছে।" };
}

const bannerSchema = z.object({
  id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  placement: z.enum(["hero", "promo_strip", "category", "popup"]),
  title: z.string().trim().min(1, "ব্যানারের শিরোনাম দিন").max(120),
  subtitle: opt(200),
  image_path: z.string().trim().max(500),
  link_url: z
    .string()
    .trim()
    .max(300)
    .refine((v) => !v || v.startsWith("/") || v.startsWith("https://"), "লিংক / বা https:// দিয়ে শুরু হবে")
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
  if (row.placement !== "promo_strip" && !row.image_path) return { error: "এই ব্যানারে একটি ছবি লাগবে।" };
  const db = await createSupabaseServerClient();
  const { error } = id
    ? await db
        .from("banners")
        .update({ ...row, image_path: row.image_path || "" })
        .eq("id", id)
    : await db.from("banners").insert({ ...row, image_path: row.image_path || "" });
  if (error)
    return {
      error: error.message.includes("ends_at") ? "শেষের সময় শুরুর পরে হতে হবে।" : "ব্যানার সংরক্ষণ করা যায়নি।",
    };
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "ব্যানার সংরক্ষণ হয়েছে।" };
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

/** Saves homepage section order, visibility and titles together. */
export async function saveSections(_: ContentState, form: FormData): Promise<ContentState> {
  await requirePermission("content.write");
  const ids = form.getAll("id").map(String);
  const db = await createSupabaseServerClient();
  for (const [i, id] of ids.entries()) {
    if (!z.string().uuid().safeParse(id).success) continue;
    const title = String(form.get(`title-${id}`) ?? "")
      .trim()
      .slice(0, 80);
    const { error } = await db
      .from("homepage_sections")
      .update({ position: i + 1, is_active: form.get(`active-${id}`) === "on", title: title || null })
      .eq("id", id);
    if (error) return { error: "হোমপেজের বিন্যাস সংরক্ষণ করা যায়নি।" };
  }
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "হোমপেজ হালনাগাদ হয়েছে।" };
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
] as const;
const sorts = ["newest", "best", "price_asc", "price_desc", "rating", "discount"] as const;

/** Adds a homepage section at the end. A "product_list" section can show one category. */
export async function addSection(_: ContentState, form: FormData): Promise<ContentState> {
  await requirePermission("content.write");
  const parsed = z
    .object({
      kind: z.enum(sectionKinds, "অংশের ধরন বাছাই করুন"),
      title: opt(80),
      category_slug: opt(120),
      sort: z.enum(sorts).catch("newest"),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "অংশ যোগ করা যায়নি।" };
  const { kind, title, category_slug, sort } = parsed.data;
  if (kind === "product_list" && !title) return { error: "পণ্যের তালিকার একটি শিরোনাম দিন।" };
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
  if (error) return { error: "অংশ যোগ করা যায়নি।" };
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "অংশ যোগ হয়েছে। হোমপেজের শেষে দেখাবে, ওপরে-নিচে সরাতে পারবেন।" };
}

export async function deleteSection(form: FormData) {
  await requirePermission("content.write");
  const id = z.string().uuid().safeParse(form.get("delete_id"));
  if (!id.success) return;
  const db = await createSupabaseServerClient();
  await db.from("homepage_sections").delete().eq("id", id.data);
  updateTag(CONTENT_TAG);
  revalidatePath("/admin/content");
}
