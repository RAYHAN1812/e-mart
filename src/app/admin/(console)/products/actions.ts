"use server";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { cleanStyles } from "@/lib/catalog/text-style";
import { productSchema, type PictureInput, type ProductInput } from "@/lib/admin/product-validation";
import { moveSkus } from "@/lib/admin/sku";
import { revalidatePath } from "next/cache";
import { getNextSku, getProductForEdit, type EditableProduct } from "@/lib/admin/catalog";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { noteProblem } from "@/lib/monitor";
import { missingPictures, removeUnusedPictures } from "@/lib/stored-media";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type { ProductInput };
/**
 * `product` is what is stored after the save, with the ids of new packages and pictures. With an `error` beside it, the
 * product was saved but a stock count was not.
 */
export type SaveState = { error?: string; savedId?: string; product?: EditableProduct };

const friendly = (msg: string) =>
  msg.includes("products_slug_key")
    ? "Another product already uses this slug."
    : msg.includes("product_variants_sku_key")
      ? "One of these SKUs is already used by another product."
      : msg.includes("opening stock")
        ? "You can't set opening stock. Ask someone with inventory access."
        : msg;

/** Why these pictures can't be saved, or null. What the product already has may stay as it is. */
async function pictureProblem(pictures: PictureInput[], before: string[]): Promise<string | null> {
  const fresh = pictures.map((p) => p.storage_path).filter((path) => !before.includes(path));
  if (!fresh.length) return null;
  const missing = await missingPictures("product", fresh);
  if (!missing.length) return null;
  const n = pictures.findIndex((p) => p.storage_path === missing[0]) + 1;
  return `Picture ${n} isn't in the shop's storage any more. Replace it or delete it, then save again.`;
}

type Level = { variant_id: string; on_hand: number; reserved: number };

/** Why these stock counts can't be saved, or null. Checked before anything is stored. */
async function stockProblem(
  db: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  variants: ProductInput["variants"],
): Promise<string | null> {
  const { data, error } = await db
    .from("inventory_levels")
    .select("variant_id, on_hand, reserved")
    .in(
      "variant_id",
      variants.map((v) => v.id!),
    )
    .returns<Level[]>();
  if (error) return "Nothing was saved: the stock couldn't be read. Try again in a minute.";
  for (const v of variants) {
    const now = data.find((l) => l.variant_id === v.id) ?? { on_hand: 0, reserved: 0 };
    if (now.on_hand !== v.stock!.from)
      return `Nothing was saved: the stock of ${v.sku} changed to ${now.on_hand} while this page was open. Refresh the page and enter the stock again.`;
    if (v.stock!.to < now.reserved)
      return `Nothing was saved: open orders hold ${now.reserved} of ${v.sku}, so its stock can't be less than that.`;
  }
  return null;
}

/**
 * Saves a product and answers with what is stored now. Everything in the database happens in one step, or not at all. Files
 * of pictures that were deleted or replaced are removed afterwards, unless something else, such as an order, uses them.
 */
export async function saveProduct(input: ProductInput): Promise<SaveState> {
  const ctx = await requirePermission("products.write");
  const parsed = productSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { unused_files = [], text_style, auto_sku, ...p } = parsed.data;
  const db = await createSupabaseServerClient();
  const restocked = p.variants.filter((v) => v.id && v.stock && v.stock.to !== v.stock.from);
  if (restocked.length) {
    if (!can(ctx, "inventory.write")) return { error: "You don't have permission to change stock." };
    const problem = await stockProblem(db, restocked);
    if (problem) return { error: problem };
  }
  let before: string[] = [];
  if (p.images) {
    try {
      if (p.id) {
        const { data } = await db.from("product_images").select("storage_path").eq("product_id", p.id).throwOnError();
        before = data.map((i) => i.storage_path as string);
      }
      const problem = await pictureProblem(p.images, before);
      if (problem) return { error: problem };
    } catch (e) {
      await noteProblem("media", "check product pictures", e);
      return { error: "Nothing was saved: the pictures couldn't be checked. Try again in a minute." };
    }
  }
  const save = (variants: typeof p.variants) =>
    db.rpc("admin_save_product", {
      p: { ...p, variants, ...(text_style === undefined ? {} : { text_style: cleanStyles(text_style) }) },
    });
  let { data, error } = await save(p.variants);
  // The suggested number was free when the form opened. A colleague may have used it since: take the next one.
  for (let i = 0; i < 3 && !p.id && auto_sku && error?.message.includes("product_variants_sku_key"); i++) {
    ({ data, error } = await save(moveSkus(p.variants, auto_sku, await getNextSku())));
  }
  if (error) return { error: friendly(error.message) };
  const savedId = data as string;
  // The same logged step that Import & export and the Inventory page use.
  const notSet: string[] = [];
  for (const v of restocked) {
    const { error: failed } = await db.rpc("adjust_stock", {
      p_variant_id: v.id,
      p_change: v.stock!.to - v.stock!.from,
      p_reason: "adjustment",
      p_note: "Product page",
    });
    if (failed) notSet.push(v.sku);
  }
  refreshShop(CATALOG_TAG);
  await removeUnusedPictures("product", [...before, ...unused_files]);
  const product = (await getProductForEdit(savedId).catch(() => null)) ?? undefined;
  if (notSet.length)
    return {
      savedId,
      product,
      error: `The product was saved, but not the stock of ${notSet.join(", ")}. Enter it again.`,
    };
  return { savedId, product };
}

/**
 * Permanently deletes a product and its variants, images (database rows and files), stock, reviews and
 * landing pages. Order items keep their own name/variant/SKU/price snapshot (their product link is set to null),
 * so past orders and invoices stay readable. Needs products.write (enforced by RLS too).
 */
export async function deleteProduct(productId: string, confirm: string): Promise<{ ok?: string; error?: string }> {
  await requirePermission("products.write");
  if (confirm.trim().toUpperCase() !== "DELETE") return { error: "Type DELETE to confirm." };
  if (!/^[0-9a-f-]{36}$/i.test(productId)) return { error: "Unknown product." };
  const db = await createSupabaseServerClient();
  const { data: product } = await db.from("products").select("id, name").eq("id", productId).maybeSingle();
  if (!product) return { error: "This product no longer exists." };
  const { data: images } = await db.from("product_images").select("storage_path").eq("product_id", productId);
  const paths = (images ?? []).map((i) => i.storage_path as string);
  const { error } = await db.from("products").delete().eq("id", productId);
  if (error) {
    return {
      error:
        error.code === "23503"
          ? "This product is used in supplier purchase orders, so it can't be deleted. Archive it instead."
          : "Couldn't delete the product.",
    };
  }
  // Only after the database delete worked. Files that another product or a past order shows stay.
  await removeUnusedPictures("product", paths);
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/products");
  return { ok: `Deleted "${product.name}". Past orders still show it.` };
}
