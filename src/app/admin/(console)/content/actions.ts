"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { refreshShop } from "@/lib/cache/refresh-shop";
import type { FormState } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { CONTENT_TAG } from "@/lib/catalog/queries";
import { textToBlocks } from "@/lib/content/blocks";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const on = z.preprocess((v) => v === "on", z.boolean());

export async function savePage(_: FormState, form: FormData): Promise<FormState> {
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
  const { data, error } = await db
    .from("pages")
    .update({
      ...rest,
      body: textToBlocks(body),
      updated_by: ctx.userId,
      published_at: rest.is_published ? new Date().toISOString() : null,
    })
    .eq("slug", slug)
    .select("slug");
  if (error || !data.length) return { error: "Couldn't save the page. Reload it and try again." };
  updateTag(`page:${slug}`);
  refreshShop(CONTENT_TAG);
  return { ok: "Page saved." };
}

const testimonialSchema = z.object({
  id: z
    .guid()
    .or(z.literal(""))
    .transform((v) => v || undefined),
  customer_name: z.string().trim().min(1, "Add the customer's name").max(80),
  location: opt(80),
  body: z.string().trim().min(1, "Add what the customer said").max(500),
  rating: z.coerce.number().int().min(1).max(5).catch(5),
  position: z.coerce.number().int().min(0).max(1000).catch(0),
  is_published: on,
});

/** Adds or edits a customer story shown in the "What customers say" section. */
export async function saveTestimonial(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("content.write");
  const parsed = testimonialSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, ...row } = parsed.data;
  const db = await createSupabaseServerClient();
  const { data, error } = id
    ? await db.from("testimonials").update(row).eq("id", id).select("id")
    : await db.from("testimonials").insert(row).select("id");
  if (error) return { error: "Couldn't save the customer story." };
  if (!data.length) return { error: "This story was deleted meanwhile. Reload the page." };
  refreshShop(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: id ? "Customer story saved." : "Customer story added." };
}

export async function deleteTestimonial(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("content.write");
  const id = z.guid().safeParse(form.get("id"));
  if (!id.success) return { error: "This story was not found." };
  const db = await createSupabaseServerClient();
  const { error } = await db.from("testimonials").delete().eq("id", id.data);
  if (error) return { error: "Couldn't delete the story. Try again." };
  refreshShop(CONTENT_TAG);
  revalidatePath("/admin/content");
  return { ok: "Customer story deleted." };
}
