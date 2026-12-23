"use server";
import { within, clientIp, tooMany } from "@/lib/rate-limit";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { serverEnv } from "@/lib/env.server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { trapped } from "@/lib/trap";

export type NewsletterState = { ok?: boolean; error?: string };

const schema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  consent: z.literal("on", { message: "Tick the box to agree to receive emails" }),
});

export async function subscribeNewsletter(_: NewsletterState, form: FormData): Promise<NewsletterState> {
  if (trapped(form)) return { ok: true };
  const parsed = schema.safeParse({ email: form.get("email"), consent: form.get("consent") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (!(await within("newsletter-ip", await clientIp()))) return { error: tooMany };
  if (!isSupabaseConfigured || !serverEnv.SUPABASE_SECRET_KEY)
    return { error: "Sign-up is not available yet. Please try again later." };
  const db = createSupabaseAdminClient();
  const { error } = await db
    .from("newsletter_subscribers")
    .upsert(
      { email: parsed.data.email, status: "subscribed", source: "footer", unsubscribed_at: null },
      { onConflict: "email" },
    );
  if (error) return { error: "We couldn't save your email. Please try again." };
  return { ok: true };
}
