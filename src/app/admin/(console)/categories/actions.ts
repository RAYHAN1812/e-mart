"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refreshShop } from "@/lib/cache/refresh-shop";
import type { FormState } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { chosenPicture, removeUnusedPictures, uploadsIn } from "@/lib/stored-media";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const slug = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "The link name takes small English letters, numbers and single dashes");
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const bool = z.preprocess((v) => v === "on" || v === "true", z.boolean());

const categorySchema = z.object({
  id: z
    .guid()
    .or(z.literal(""))
    .transform((v) => v || undefined),
  name: z.string().trim().min(1, "Give the category a name").max(80),
  slug,
  parent_id: z
    .guid()
    .or(z.literal(""))
    .transform((v) => v || null),
  position: z.coerce.number().int().min(0).max(10000),
  is_active: bool,
  show_in_nav: bool,
  description: opt(1000),
  seo_title: opt(70),
  seo_description: opt(170),
});

const dbError = (msg: string) =>
  msg.includes("slug")
    ? "Another category already has this link name."
    : msg.includes("foreign key")
      ? "Move or delete what's inside it first."
      : "Couldn't save. Please try again.";

export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("products.write");
  const parsed = categorySchema.safeParse({
    ...Object.fromEntries(form),
    is_active: form.get("is_active") ?? "false",
    show_in_nav: form.get("show_in_nav") ?? "false",
  });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, parent_id, ...row } = parsed.data;
  const db = await createSupabaseServerClient();
  const { data: all, error: unread } = await db.from("categories").select("id, parent_id, image_path");
  if (unread) return { error: dbError(unread.message) };
  const old = all.find((c) => c.id === id);
  if (id && !old) return { error: "This category was deleted meanwhile." };
  // Otherwise both would be missing from every list, because nothing leads to them any more.
  for (let up = parent_id; id && up; up = all.find((c) => c.id === up)?.parent_id ?? null)
    if (up === id) return { error: "A category can't be inside itself or inside one of its own subcategories." };
  const picture = await chosenPicture("category", form.get("image_path"), old?.image_path ?? null);
  if ("error" in picture) return picture;
  if (row.show_in_nav) {
    let q = db.from("categories").select("id", { count: "exact", head: true }).eq("show_in_nav", true);
    if (id) q = q.neq("id", id);
    const { count } = await q;
    if ((count ?? 0) >= 3) return { error: "Only 3 categories can be in the navigation bar. Turn one off first." };
  }
  const { data, error } = id
    ? await db
        .from("categories")
        .update({ ...row, parent_id, image_path: picture.path })
        .eq("id", id)
        .select("id")
    : await db
        .from("categories")
        .insert({ ...row, parent_id, image_path: picture.path })
        .select("id");
  if (error) return { error: dbError(error.message) };
  if (!data.length) return { error: "This category was deleted meanwhile." };
  await removeUnusedPictures("category", [...uploadsIn("category", form.getAll("uploaded")), old?.image_path]);
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/categories");
  return { ok: id ? "Category saved." : "Category added." };
}

export async function deleteCategory(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("products.write");
  const id = z.guid().safeParse(form.get("id"));
  if (!id.success) return { error: "This category was not found." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("categories").delete().eq("id", id.data).select("name, image_path");
  if (error)
    return {
      error:
        error.code === "23503"
          ? "Move its products and subcategories somewhere else first."
          : "Couldn't delete the category. Try again.",
    };
  if (data[0]) await removeUnusedPictures("category", [data[0].image_path]);
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/categories");
  return { ok: data[0] ? `“${data[0].name}” deleted.` : "This category was already deleted." };
}
