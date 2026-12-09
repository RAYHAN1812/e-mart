"use server";
import { revalidatePath, updateTag } from "next/cache";
import type { FormState } from "@/components/admin/action-form";
import { parsePriceStock } from "@/lib/admin/csv";
import { can } from "@/lib/auth/permissions";
import { bnNum } from "@/lib/bn";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const MAX_ROWS = 2000;

/** Updates price, compare-at price and stock by SKU. Stock is set to the given count through a logged adjustment. */
export async function importPriceStock(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requirePermission("products.write");
  const file = form.get("file");
  const text = file instanceof File && file.size ? await file.text() : String(form.get("text") ?? "");
  if (text.length > 2_000_000) return { error: "ফাইল খুব বড় (২ MB-এর কম রাখুন)।" };
  const { rows, errors } = parsePriceStock(text);
  if (errors.length) return { error: errors.slice(0, 5).join("; ") };
  if (!rows.length) return { error: "কোনো সারি পাওয়া যায়নি।" };
  if (rows.length > MAX_ROWS) return { error: `একবারে সর্বোচ্চ ${MAX_ROWS} সারি।` };
  const wantsStock = rows.some((r) => r.stock !== undefined);
  if (wantsStock && !can(ctx, "inventory.write")) return { error: "স্টক বদলানোর অনুমতি আপনার নেই।" };

  const db = await createSupabaseServerClient();
  const { data: variants } = await db
    .from("product_variants")
    .select("id, sku, price, compare_at_price, inventory:inventory_levels(on_hand)")
    .in(
      "sku",
      rows.map((r) => r.sku),
    );
  const bySku = new Map(
    (variants ?? []).map((v) => [
      String(v.sku).toLowerCase(),
      v as unknown as {
        id: string;
        price: number;
        compare_at_price: number | null;
        inventory: { on_hand: number } | null;
      },
    ]),
  );
  const problems: string[] = [];
  let priced = 0;
  let stocked = 0;
  for (const r of rows) {
    const v = bySku.get(r.sku.toLowerCase());
    if (!v) {
      problems.push(`লাইন ${r.line}: ${r.sku} পাওয়া যায়নি`);
      continue;
    }
    const price = r.price ?? v.price;
    const compareAt = r.compareAt === undefined ? v.compare_at_price : r.compareAt;
    if (compareAt != null && compareAt <= price) {
      problems.push(`লাইন ${r.line}: আগের দাম বর্তমান দামের চেয়ে বেশি হতে হবে`);
      continue;
    }
    if (price !== v.price || compareAt !== v.compare_at_price) {
      const { error } = await db.from("product_variants").update({ price, compare_at_price: compareAt }).eq("id", v.id);
      if (error) problems.push(`লাইন ${r.line}: দাম হালনাগাদ হয়নি`);
      else priced++;
    }
    if (r.stock !== undefined) {
      const change = r.stock - (v.inventory?.on_hand ?? 0);
      if (change !== 0) {
        const { error } = await db.rpc("adjust_stock", {
          p_variant_id: v.id,
          p_change: change,
          p_reason: "adjustment",
          p_note: "CSV ইমপোর্ট",
        });
        if (error) problems.push(`লাইন ${r.line}: স্টক হালনাগাদ হয়নি (সংরক্ষিত পরিমাণের কম হতে পারে না)`);
        else stocked++;
      }
    }
  }
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/products");
  revalidatePath("/admin/inventory");
  const summary = `${bnNum(priced)}টি দাম ও ${bnNum(stocked)}টি স্টক হালনাগাদ হয়েছে।`;
  return problems.length ? { error: `${summary} সমস্যা: ${problems.slice(0, 8).join("; ")}` } : { ok: summary };
}
