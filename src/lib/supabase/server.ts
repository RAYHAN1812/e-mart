import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { isSupabaseConfigured, publicEnv } from "@/lib/env";
import { sessionCookie } from "./session-cookie";

/** Per-request client acting as the signed-in user. RLS applies. */
export async function createSupabaseServerClient() {
  if (!isSupabaseConfigured) throw new Error("Supabase is not configured");
  // The auth client reads the clock as it starts, so this always runs at request time.
  await connection();
  const cookieStore = await cookies();
  return createServerClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL!, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    cookieOptions: sessionCookie,
    cookies: {
      getAll: () => cookieStore.getAll(),
      setAll: (toSet) => {
        try {
          for (const { name, value, options } of toSet) cookieStore.set(name, value, options);
        } catch {
          // Called from a Server Component: the proxy refreshes the session instead.
        }
      },
    },
  });
}
