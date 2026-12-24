"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import type { FormState } from "@/components/admin/use-send";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  status: z.enum(["approved", "rejected", "pending"]),
  reply: z.string().trim().max(2000).optional(),
});

export async function moderateReview(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("reviews.moderate");
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Reload the page and try again." };
  const { id, productId, status, reply } = parsed.data;
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("reviews")
    .update({ status, reply: reply || null, replied_at: reply ? new Date().toISOString() : null })
    .eq("id", id)
    .select("id");
  if (error || !data.length) return { error: "The review couldn't be saved. Try again." };
  updateTag(`reviews:${productId}`);
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/reviews");
  return {
    ok: status === "approved" ? "Saved. The review is shown in the shop." : "Rejected. The review is not shown.",
  };
}
