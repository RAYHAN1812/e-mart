"use server";
import { safeLocalPath } from "@/lib/safe-redirect";
import { allow, clientIp, tooMany } from "@/lib/rate-limit";
import { redirect } from "next/navigation";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const schema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Passwords have at least 8 characters"),
  next: z.string().optional(),
});

export type LoginState = { error?: string };

export async function staffSignIn(_: LoginState, form: FormData): Promise<LoginState> {
  if (!isSupabaseConfigured) return { error: "Sign-in is not available yet: the database is not connected." };
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const ip = await clientIp();
  if (!(await allow("staff-login-ip", ip, 20, 900)) || !(await allow("staff-login", parsed.data.email, 8, 900)))
    return { error: tooMany };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) return { error: "Email or password is incorrect." };
  const { data } = await supabase.rpc("my_staff_context");
  if (!data) {
    await supabase.auth.signOut();
    return { error: "This account is not a staff account." };
  }
  const next = parsed.data.next;
  const target = safeLocalPath(next, "/admin");
  redirect(target.startsWith("/admin") ? target : "/admin");
}
