"use server";
import { safeLocalPath } from "@/lib/safe-redirect";
import { within, clientIp, tooMany } from "@/lib/rate-limit";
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
  if (!(await within("staff-login-ip", ip)) || !(await within("staff-login", parsed.data.email)))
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
