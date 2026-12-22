"use server";
import { safeLocalPath } from "@/lib/safe-redirect";
import { within, clientIp, tooMany } from "@/lib/rate-limit";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { trapped } from "@/lib/trap";

export type AuthState = { error?: string; message?: string };

const checkEmail = { message: "Check your email for a link to confirm your account." };

const email = z.string().trim().toLowerCase().email("Enter a valid email address");
const password = z.string().min(8, "Use at least 8 characters").max(72, "Use at most 72 characters");
const safeNext = (n: unknown) => {
  const path = safeLocalPath(n, "/account");
  return path.startsWith("/admin") ? "/account" : path;
};
const unavailable = { error: "Accounts are not available yet. You can still order as a guest." };

export async function signIn(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  const parsed = z
    .object({ email, password: z.string().min(1, "Enter your password") })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const ip = await clientIp();
  if (!(await within("login-ip", ip)) || !(await within("login", parsed.data.email))) return { error: tooMany };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error)
    return {
      error:
        error.code === "email_not_confirmed"
          ? "Confirm your email first. Check your inbox for the link."
          : "Email or password is incorrect.",
    };
  redirect(safeNext(form.get("next")));
}

export async function signUp(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  if (trapped(form)) return checkEmail;
  if (!(await within("signup-ip", await clientIp()))) return { error: tooMany };
  const parsed = z
    .object({ full_name: z.string().trim().min(2, "Enter your name").max(120), email, password })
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
          ? "Choose a stronger password."
          : "We couldn't create your account. Please try again.",
    };
  if (data.session) redirect(safeNext(form.get("next")));
  // Same message whether or not the email already has an account, so sign-up can't be used to look up emails.
  return checkEmail;
}

export async function requestPasswordReset(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  if (!(await within("reset-ip", await clientIp())) || !(await within("reset", parsed.data))) return { error: tooMany };
  const supabase = await createSupabaseServerClient();
  await supabase.auth.resetPasswordForEmail(parsed.data, {
    redirectTo: `${publicEnv.NEXT_PUBLIC_SITE_URL}/auth/callback?next=/account/reset-password`,
  });
  return { message: "If that email has an account, we've sent a link to reset the password." };
}

export async function updatePassword(_: AuthState, form: FormData): Promise<AuthState> {
  if (!isSupabaseConfigured) return unavailable;
  const parsed = password.safeParse(form.get("password"));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password: parsed.data });
  if (error) return { error: "Your reset link has expired. Request a new one." };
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
      full_name: z.string().trim().min(2, "Enter your name").max(120),
      phone: z
        .string()
        .trim()
        .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
        .pipe(z.union([z.literal(""), z.string().regex(/^01[3-9]\d{8}$/, "Enter an 11-digit mobile number")])),
    })
    .safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const supabase = await createSupabaseServerClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return { error: "Your session has ended. Sign in again." };
  const { error } = await supabase
    .from("profiles")
    .update({ full_name: parsed.data.full_name, phone: parsed.data.phone || null })
    .eq("id", auth.user.id);
  return error ? { error: "We couldn't save your details. Please try again." } : { message: "Saved." };
}
