"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  email: z.string().email("সঠিক ইমেইল ঠিকানা দিন"),
  password: z.string().min(8, "পাসওয়ার্ড অন্তত ৮ অক্ষরের"),
  next: z.string().optional(),
});

export type LoginState = { error?: string };

export async function staffSignIn(_: LoginState, form: FormData): Promise<LoginState> {
  if (!isSupabaseConfigured) return { error: "এখনো সাইন ইন করা যাবে না: ডেটাবেস যুক্ত নেই।" };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return { error: "ইমেইল বা পাসওয়ার্ড ভুল।" };
  const { data } = await supabase.rpc("my_staff_context");
  if (!data) {
    await supabase.auth.signOut();
    return { error: "এটি স্টাফ অ্যাকাউন্ট নয়।" };
  }
  const next = parsed.data.next;
  redirect(next && next.startsWith("/admin") ? next : "/admin");
}
