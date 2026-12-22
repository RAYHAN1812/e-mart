"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Reloads the page's content when an offer, banner or section starts or ends while the page is open. */
export function RefreshAt({ at }: { at: number | null }) {
  const router = useRouter();
  useEffect(() => {
    if (at === null) return;
    // Up to a second late on purpose, so the server is past the moment too. Timers can't run longer than 24 days.
    const wait = at - Date.now() + 500;
    if (wait > 2_000_000_000) return;
    const t = setTimeout(() => router.refresh(), Math.max(1000, wait));
    return () => clearTimeout(t);
  }, [at, router]);
  return null;
}
