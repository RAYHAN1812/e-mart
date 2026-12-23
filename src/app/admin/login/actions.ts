"use server";
import { safeLocalPath } from "@/lib/safe-redirect";
import { within, clientIp, tooMany } from "@/lib/rate-limit";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { z } from "zod";
import { recordSignIn } from "@/lib/auth/sign-in-log";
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
  const { email } = parsed.data;
  if (!(await within("staff-login-ip", ip)) || !(await within("staff-login", email))) {
    after(() => recordSignIn(email, "too many attempts"));
    return { error: tooMany };
  }
  const supabase = await createSupabaseServerClient();
  const { data: signedIn, error } = await supabase.auth.signInWithPassword({ email, password: parsed.data.password });
  if (error) {
    after(() => recordSignIn(email, "wrong email or password"));
    return { error: "Email or password is incorrect." };
  }
  const { data } = await supabase.rpc("my_staff_context");
  if (!data) {
    await supabase.auth.signOut();
    after(() => recordSignIn(email, "not a staff account", signedIn.user.id));
    return { error: "This account is not a staff account." };
  }
  after(() => recordSignIn(email, "signed in", signedIn.user.id));
  const next = parsed.data.next;
  const target = safeLocalPath(next, "/admin");
  redirect(target.startsWith("/admin") ? target : "/admin");
}
