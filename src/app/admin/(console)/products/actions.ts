"use server";
import { cleanStyles } from "@/lib/catalog/text-style";
import { productSchema, type ProductInput } from "@/lib/admin/product-validation";
import { updateTag } from "next/cache";
import { checkImage } from "@/lib/uploads";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type { ProductInput };
export type SaveState = { error?: string; savedId?: string };

const friendly = (msg: string) =>
  msg.includes("products_slug_key")
    ? "Another product already uses this slug."
    : msg.includes("product_variants_sku_key")
      ? "One of these SKUs is already used by another product."
      : msg.includes("opening stock")
        ? "You can't set opening stock. Ask someone with inventory access."
        : msg;

export async function saveProduct(input: ProductInput): Promise<SaveState> {
  await requirePermission("products.write");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("admin_save_product", { p: parsed.data });
  if (error) return { error: friendly(error.message) };
  if (parsed.data.package_select !== undefined) {
    const r = await db
      .from("products")
      .update({ package_select: parsed.data.package_select })
      .eq("id", data as string);
    if (r.error)
      return { error: "Saved, but package selection could not be updated. Apply the latest database update." };
  }
  if (parsed.data.text_style !== undefined) {
    const r = await db
      .from("products")
      .update({ text_style: cleanStyles(parsed.data.text_style) })
      .eq("id", data as string);
    if (r.error)
      return { error: "Saved, but the text styling could not be updated. Apply the latest database update." };
  }
  updateTag(CATALOG_TAG);
  return { savedId: data as string };
}

/** Uploads to the product-media bucket with the staff member's own session, so storage policies apply. */
export async function uploadProductImage(form: FormData): Promise<{ path?: string; error?: string }> {
  await requirePermission("products.write");
  const img = await checkImage(form.get("file"));
  if ("error" in img) return { error: img.error };
  const path = `products/${crypto.randomUUID()}.${img.ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from("product-media")
    .upload(path, img.file, { contentType: img.type, cacheControl: "31536000" });
  if (error) return { error: "Upload failed. File storage may not be set up yet; you can paste an image URL instead." };
  return { path };
}
