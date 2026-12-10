"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import type { FormState } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(1, "Enter a name").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use lowercase English letters, numbers and - for the link")
    .max(80),
  logo_path: z.string().trim().max(500).optional(),
  is_active: z.string().optional(),
});

export async function saveBrand(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("products.write");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, ...v } = parsed.data;
  const row = { name: v.name, slug: v.slug, logo_path: v.logo_path || null, is_active: v.is_active === "on" };
  const db = await createSupabaseServerClient();
  const { error } = id ? await db.from("brands").update(row).eq("id", id) : await db.from("brands").insert(row);
  if (error) return { error: error.code === "23505" ? "A brand with this link already exists." : "Couldn't save." };
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/brands");
  return { ok: id ? "Updated." : "Brand added." };
}
