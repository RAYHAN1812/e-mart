"use server";
import { revalidatePath } from "next/cache";
import { refreshShop } from "@/lib/cache/refresh-shop";
import type { FormState } from "@/components/admin/action-form";
import { parsePriceStock } from "@/lib/admin/csv";
import { can } from "@/lib/auth/permissions";
import { bnNum } from "@/lib/bn";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_ROWS = 2000;
type Variant = {
  id: string;
  sku: string;
  price: number;
  compare_at_price: number | null;
  inventory: { on_hand: number } | null;
};

/** Updates price, compare-at price and stock by SKU. Stock is set to the given count through a logged adjustment. */
export async function importPriceStock(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requirePermission("products.write");
  const file = form.get("file");
  const text = file instanceof File && file.size ? await file.text() : String(form.get("text") ?? "");
  if (text.length > 2_000_000) return { error: "File is too large (keep it under 2 MB)." };
  const { rows, errors } = parsePriceStock(text);
  if (errors.length) return { error: errors.slice(0, 5).join("; ") };
  if (!rows.length) return { error: "No rows found." };
  if (rows.length > MAX_ROWS) return { error: `At most ${MAX_ROWS} rows at a time.` };
  const wantsStock = rows.some((r) => r.stock !== undefined);
  if (wantsStock && !can(ctx, "inventory.write")) return { error: "You don't have permission to change stock." };

  const db = await createSupabaseServerClient();
  const bySku = new Map<string, Variant>();
  // In groups: the SKUs travel in the address, which may not get too long.
  for (let i = 0; i < rows.length; i += 200) {
    const { data, error } = await db
      .from("product_variants")
      .select("id, sku, price, compare_at_price, inventory:inventory_levels(on_hand)")
      .in(
        "sku",
        rows.slice(i, i + 200).map((r) => r.sku),
      )
      .returns<Variant[]>();
    if (error) return { error: "Couldn't read the products, so nothing was changed. Try again." };
    for (const v of data) bySku.set(v.sku.toLowerCase(), v);
  }
  const problems: string[] = [];
  let priced = 0;
  let stocked = 0;
  for (const r of rows) {
    const v = bySku.get(r.sku.toLowerCase());
    if (!v) {
      problems.push(`Line ${r.line}: ${r.sku} not found`);
      continue;
    }
    const price = r.price ?? v.price;
    const compareAt = r.compareAt === undefined ? v.compare_at_price : r.compareAt;
    if (compareAt != null && compareAt <= price) {
      problems.push(`Line ${r.line}: compare-at price must be higher than the price`);
      continue;
    }
    if (price !== v.price || compareAt !== v.compare_at_price) {
      const { data, error } = await db
        .from("product_variants")
        .update({ price, compare_at_price: compareAt })
        .eq("id", v.id)
        .select("id");
      if (error || !data.length) problems.push(`Line ${r.line}: price not updated`);
      else priced++;
    }
    if (r.stock !== undefined) {
      const change = r.stock - (v.inventory?.on_hand ?? 0);
      if (change !== 0) {
        const { error } = await db.rpc("adjust_stock", {
          p_variant_id: v.id,
          p_change: change,
          p_reason: "adjustment",
          p_note: "CSV import",
        });
        if (error) problems.push(`Line ${r.line}: stock not updated (can't go below reserved quantity)`);
        else stocked++;
      }
    }
  }
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  const summary = `Updated ${bnNum(priced)} prices and ${bnNum(stocked)} stock levels.`;
  return problems.length ? { error: `${summary} Problems: ${problems.slice(0, 8).join("; ")}` } : { ok: summary };
}
