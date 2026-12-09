"use server";
import { updateTag } from "next/cache";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ReviewState = { ok?: boolean; error?: string };

const schema = z.object({
  productId: z.string().uuid(),
  rating: z.coerce.number().int().min(1, "স্টার রেটিং বাছুন").max(5),
  title: z.string().trim().max(120).optional(),
  body: z.string().trim().min(10, "অন্তত ১০ অক্ষর লিখুন").max(3000),
});

export async function submitReview(_: ReviewState, form: FormData): Promise<ReviewState> {
  const user = await getCurrentUser();
  if (!user) return { error: "রিভিউ লিখতে সাইন ইন করুন।" };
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
  if (error) return { error: "রিভিউ সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।" };
  updateTag(`reviews:${parsed.data.productId}`);
  return { ok: true };
}
