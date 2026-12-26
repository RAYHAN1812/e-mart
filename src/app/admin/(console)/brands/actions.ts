"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refreshShop } from "@/lib/cache/refresh-shop";
import type { FormState } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { chosenPicture, removeUnusedPictures, uploadsIn } from "@/lib/stored-media";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  id: z.guid().or(z.literal("")),
  name: z.string().trim().min(1, "Give the brand a name").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "The link name takes small English letters, numbers and single dashes")
    .max(80),
});

function refresh() {
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/brands");
  revalidatePath("/admin/categories");
}

export async function saveBrand(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("products.write");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { id, ...names } = parsed.data;
  const db = await createSupabaseServerClient();
  const old = id ? await db.from("brands").select("logo_path").eq("id", id).maybeSingle() : null;
  if (old && !old.data) return { error: old.error ? "Couldn't save. Try again." : "This brand was deleted meanwhile." };
  const logo = await chosenPicture("brand", form.get("logo_path"), old?.data?.logo_path ?? null);
  if ("error" in logo) return logo;
  const row = { ...names, logo_path: logo.path, is_active: form.get("is_active") === "on" };
  const { data, error } = id
    ? await db.from("brands").update(row).eq("id", id).select("id")
    : await db.from("brands").insert(row).select("id");
  if (error)
    return {
      error: error.code === "23505" ? "Another brand already has this name or link name." : "Couldn't save. Try again.",
    };
  if (!data.length) return { error: "This brand was deleted meanwhile." };
  await removeUnusedPictures("brand", [...uploadsIn("brand", form.getAll("uploaded")), old?.data?.logo_path]);
  refresh();
  return { ok: id ? "Brand saved." : "Brand added." };
}

export async function deleteBrand(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("products.write");
  const id = z.guid().safeParse(form.get("id"));
  if (!id.success) return { error: "This brand was not found." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.from("brands").delete().eq("id", id.data).select("name, logo_path");
  if (error) return { error: "Couldn't delete the brand. Try again." };
  if (data[0]) await removeUnusedPictures("brand", [data[0].logo_path]);
  refresh();
  return { ok: data[0] ? `“${data[0].name}” deleted.` : "This brand was already deleted." };
}
