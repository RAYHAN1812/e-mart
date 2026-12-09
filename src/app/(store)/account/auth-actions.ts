"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthState = { error?: string; message?: string };

const email = z.string().trim().toLowerCase().email("সঠিক ইমেইল ঠিকানা দিন");
const password = z.string().min(8, "অন্তত ৮ অক্ষর দিন").max(72, "সর্বোচ্চ ৭২ অক্ষর দিন");
const safeNext = (n: unknown) =>
  typeof n === "string" && n.startsWith("/") && !n.startsWith("//") && !n.startsWith("/admin") ? n : "/account";
const unavailable = { error: "অ্যাকাউন্ট এখনো চালু হয়নি। অ্যাকাউন্ট ছাড়াই অর্ডার করতে পারেন।" };

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  const parsed = z
    .object({ email, password: z.string().min(1, "পাসওয়ার্ড দিন") })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error)
    return {
      error:
        error.code === "email_not_confirmed"
          ? "আগে ইমেইল নিশ্চিত করুন। ইনবক্সে লিংক দেখুন।"
          : "ইমেইল বা পাসওয়ার্ড ভুল।",
    };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  const parsed = z
    .object({ full_name: z.string().trim().min(2, "আপনার নাম দিন").max(120), email, password })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.full_name },
      emailRedirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/account`,
    },
  });
  if (error)
    return {
      error:
        error.code === "weak_password"
          ? "আরও শক্ত পাসওয়ার্ড দিন।"
          : "অ্যাকাউন্ট খোলা যায়নি। আবার চেষ্টা করুন।",
    };
  if (data.session) redirect(safeNext(form.get("next")));
  // Same message whether or not the email already has an account, so sign-up can't be used to look up emails.
  return { message: "অ্যাকাউন্ট নিশ্চিত করার লিংক আপনার ইমেইলে পাঠানো হয়েছে।" };
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/account/reset-password`,
  });
  return { message: "এই ইমেইলে অ্যাকাউন্ট থাকলে পাসওয়ার্ড রিসেটের লিংক পাঠানো হয়েছে।" };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  const parsed = password.safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: "রিসেট লিংকের মেয়াদ শেষ। নতুন লিংক চান।" };
  redirect("/account");
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function updateProfile(_: AuthState, form: FormData): Promise<AuthState> {
  const parsed = z
    .object({
      full_name: z.string().trim().min(2, "আপনার নাম দিন").max(120),
      phone: z
        .string()
        .trim()
        .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
        .pipe(z.union([z.literal(""), z.string().regex(/^01[3-9]\d{8}$/, "১১ সংখ্যার মোবাইল নম্বর দিন")])),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "সেশন শেষ হয়েছে। আবার সাইন ইন করুন।" };
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.full_name, phone: parsed.data.phone || null })
    .eq("id", auth.user.id);
  return error ? { error: "তথ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।" } : { message: "সংরক্ষণ হয়েছে।" };
}
