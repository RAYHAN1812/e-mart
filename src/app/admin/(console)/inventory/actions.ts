"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdjustState = { ok?: string; error?: string };

const schema = z.object({
  variantId: z.string().uuid(),
  change: z.coerce
    .number()
    .int()
    .refine((n) => n !== 0, "Enter a number other than zero")
    .refine((n) => Math.abs(n) <= 100000, "That change is too large"),
  reason: z.enum(["purchase", "adjustment", "damage", "return_restock"]),
  note: z.string().trim().max(300).optional(),
});

/** Every change goes through adjust_stock, which checks inventory.write and records a stock movement. */
export async function adjustStock(_: AdjustState, form: FormData): Promise<AdjustState> {
  await requirePermission("inventory.write");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { variantId, change, reason, note } = parsed.data;
  if (reason === "damage" && change > 0) return { error: "Damage removes stock, so use a negative number." };
  const db = await createSupabaseServerClient();
  const { error } = await db.rpc("adjust_stock", {
    p_variant_id: variantId,
    p_change: change,
    p_reason: reason,
    p_note: note || null,
  });
  if (error)
    return {
      error: error.message.includes("check")
        ? "Stock can't go below what's reserved for open orders."
        : "Couldn't change stock.",
    };
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/inventory");
  return { ok: `Stock ${change > 0 ? "added" : "removed"}.` };
}
