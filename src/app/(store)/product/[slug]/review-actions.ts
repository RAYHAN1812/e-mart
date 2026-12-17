"use server";
import { allow, tooMany } from "@/lib/rate-limit";
import { updateTag } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ReviewState = { ok?: boolean; error?: string };

const schema = z.object({
  productId: z.string().uuid(),
  rating: z.coerce.number().int().min(1, "Choose a star rating").max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(10, "Write at least 10 characters").max(3000),
});

export async function submitReview(_: ReviewState, form: FormData): Promise<ReviewState> {
  const user = await getCurrentUser();
  if (!user) return { error: "Sign in to write a review." };
  if (!(await allow("review", user.id, 5, 3600))) return { error: tooMany };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.from("reviews").insert({
    product_id: parsed.data.productId,
    user_id: user.id,
    rating: parsed.data.rating,
    title: parsed.data.title || null,
    body: parsed.data.body,
  });
  if (error?.code === "23505") return { error: "You have already reviewed this product." };
  if (error) return { error: "We couldn't save your review. Please try again." };
  updateTag(`reviews:${parsed.data.productId}`);
  return { ok: true };
}
