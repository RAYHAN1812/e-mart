"use server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type NewsletterState = { ok?: boolean; error?: string };

const schema = z.object({
  email: z.string().trim().toLowerCase().email("সঠিক ইমেইল ঠিকানা দিন"),
  consent: z.literal("on", { message: "ইমেইল পেতে সম্মতির ঘরে টিক দিন" }),
});

export async function subscribeNewsletter(_: NewsletterState, form: FormData): Promise<NewsletterState> {
  const parsed = schema.safeParse({ email: form.get("email"), consent: form.get("consent") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (!isSupabaseConfigured || !serverEnv.SUPABASE_SECRET_KEY)
    return { error: "সাবস্ক্রিপশন এখন চালু নেই। পরে আবার চেষ্টা করুন।" };
  const db = createSupabaseAdminClient();
  const { error } = await db
    .from("newsletter_subscribers")
    .upsert(
      { email: parsed.data.email, status: "subscribed", source: "footer", unsubscribed_at: null },
      { onConflict: "email" },
    );
  if (error) return { error: "ইমেইলটি সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।" };
  return { ok: true };
}
