"use server";
import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  id: z.string().uuid(),
  productId: z.string().uuid(),
  status: z.enum(["approved", "rejected", "pending"]),
  reply: z.string().trim().max(2000).optional(),
});

export async function moderateReview(form: FormData) {
  await requirePermission("reviews.moderate");
  const { id, productId, status, reply } = schema.parse(Object.fromEntries(form));
  const db = await createSupabaseServerClient();
  await db
    .from("reviews")
    .update({ status, reply: reply || null, replied_at: reply ? new Date().toISOString() : null })
    .eq("id", id);
  updateTag(`reviews:${productId}`);
  updateTag(CATALOG_TAG);
  revalidatePath("/admin/reviews");
}
