"use client";
import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { safeLocalPath } from "@/lib/safe-redirect";
import { startSession } from "./actions";

/** Finishes an email link whose session arrives in the URL #fragment, then leaves the page. */
export function ConfirmSession() {
  const searchParams = useSearchParams();
  const started = useRef(false);
  useEffect(() => {
    // The page refreshes once the session is stored; by then the tokens are gone from the address.
    if (started.current) return;
    started.current = true;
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
    const leave = (ok: boolean) => window.location.replace(ok ? next : "/account/login?error=link");
    startSession(access_token, refresh_token).then(leave, () => leave(false));
  }, [searchParams]);
  return null;
}
