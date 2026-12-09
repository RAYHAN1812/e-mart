"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AdjustState = { ok?: string; error?: string };

const schema = z.object({
  variantId: z.string().uuid(),
  change: z.coerce
    .number()
    .int()
    .refine((n) => n !== 0, "শূন্য ছাড়া অন্য সংখ্যা দিন")
    .refine((n) => Math.abs(n) <= 100000, "পরিবর্তনটি অনেক বড়"),
  reason: z.enum(["purchase", "adjustment", "damage", "return_restock"]),
  note: z.string().trim().max(300).optional(),
});

/** Every change goes through adjust_stock, which checks inventory.write and records a stock movement. */
export async function adjustStock(_: AdjustState, form: FormData): Promise<AdjustState> {
  await requirePermission("inventory.write");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { variantId, change, reason, note } = parsed.data;
  if (reason === "damage" && change > 0) return { error: "নষ্ট হলে স্টক কমে, তাই ঋণাত্মক সংখ্যা দিন।" };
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
        ? "চলমান অর্ডারের জন্য সংরক্ষিত পরিমাণের নিচে স্টক নামতে পারে না।"
        : "স্টক বদলানো যায়নি।",
    };
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/inventory");
  return { ok: `স্টক ${change > 0 ? "যোগ" : "কমানো"} হয়েছে।` };
}
