"use client";
import { useEffect } from "react";
import { useSearchParams } from "next/navigation";
import { safeLocalPath } from "@/lib/safe-redirect";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

/** Finishes an email link whose session arrives in the URL #fragment, then leaves the page. */
export function ConfirmSession() {
  const searchParams = useSearchParams();
  useEffect(() => {
    const next = safeLocalPath(searchParams.get("next"), "/account");
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    // Drop the tokens from the address bar and history straight away.
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    if (!access_token || !refresh_token) {
      window.location.replace("/account/login?error=link");
      return;
    }
    createSupabaseBrowserClient()
      .auth.setSession({ access_token, refresh_token })
      .then(({ error }) => window.location.replace(error ? "/account/login?error=link" : next));
  }, [searchParams]);
  return null;
}
