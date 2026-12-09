"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type FormState = { ok?: string; error?: string };
const slug = z
  .string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "লিংকে ইংরেজি ছোট হাতের অক্ষর, সংখ্যা ও একক ড্যাশ ব্যবহার করুন");
const opt = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null);
const bool = z.preprocess((v) => v === "on" || v === "true", z.boolean());

const categorySchema = z.object({
  id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "ক্যাটাগরির নাম দিন").max(80),
  slug,
  parent_id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  position: z.coerce.number().int().min(0).max(10000),
  is_active: bool,
  description: opt(1000),
  seo_title: opt(70),
  seo_description: opt(170),
});

const dbError = (msg: string) =>
  msg.includes("slug")
    ? "এই লিংক আগেই ব্যবহার হয়েছে।"
    : msg.includes("foreign key")
      ? "আগে ভেতরের জিনিসগুলো সরান বা মুছুন।"
      : "সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।";

export async function saveCategory(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("products.write");
  const parsed = categorySchema.safeParse({ ...Object.fromEntries(form), is_active: form.get("is_active") ?? "false" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, parent_id, ...row } = parsed.data;
  if (id && parent_id === id) return { error: "কোনো ক্যাটাগরি নিজের ভেতরে থাকতে পারে না।" };
  const db = await createSupabaseServerClient();
  const { error } = id
    ? await db
        .from("categories")
        .update({ ...row, parent_id: parent_id ?? null })
        .eq("id", id)
    : await db.from("categories").insert({ ...row, parent_id: parent_id ?? null });
  if (error) return { error: dbError(error.message) };
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/categories");
  return { ok: id ? "ক্যাটাগরি সংরক্ষণ হয়েছে।" : "ক্যাটাগরি যোগ হয়েছে।" };
}

export async function deleteCategory(form: FormData) {
  await requirePermission("products.write");
  const id = z.string().uuid().parse(form.get("id"));
  const db = await createSupabaseServerClient();
  await db.from("categories").delete().eq("id", id);
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/categories");
}

const brandSchema = z.object({
  id: z
    .string()
    .uuid()
    .optional()
    .or(z.literal("").transform(() => undefined)),
  name: z.string().trim().min(1, "ব্র্যান্ডের নাম দিন").max(80),
  slug,
  is_active: bool,
});

export async function saveBrand(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("products.write");
  const parsed = brandSchema.safeParse({ ...Object.fromEntries(form), is_active: form.get("is_active") ?? "false" });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, ...row } = parsed.data;
  const db = await createSupabaseServerClient();
  const { error } = id ? await db.from("brands").update(row).eq("id", id) : await db.from("brands").insert(row);
  if (error)
    return { error: error.message.includes("name") ? "A brand with that name exists." : dbError(error.message) };
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/categories");
  return { ok: id ? "ব্র্যান্ড সংরক্ষণ হয়েছে।" : "ব্র্যান্ড যোগ হয়েছে।" };
}
