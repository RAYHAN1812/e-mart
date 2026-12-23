"use server";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Turns the tokens from an email link into this browser's session. Supabase checks them; false when they aren't valid. */
export async function startSession(access_token: string, refresh_token: string): Promise<boolean> {
  if ([access_token, refresh_token].some((t) => typeof t !== "string" || !t || t.length > 8000)) return false;
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  return !error;
}
