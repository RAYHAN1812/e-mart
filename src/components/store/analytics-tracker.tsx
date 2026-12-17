"use client";
import { usePathname } from "next/navigation";
import { useEffect } from "react";

const rand = () => crypto.randomUUID().replace(/-/g, "");

/** Sends one anonymous page-view per page: random ids kept in the browser, no personal data. */
export function AnalyticsTracker() {
  const pathname = usePathname();
  useEffect(() => {
    try {
      if (navigator.doNotTrack === "1") return;
      let isNew = false;
      let visitor = localStorage.getItem("sm_vid");
      if (!visitor) {
        visitor = rand();
        isNew = true;
        localStorage.setItem("sm_vid", visitor);
      }
      let session = sessionStorage.getItem("sm_sid");
      if (!session) {
        session = rand();
        sessionStorage.setItem("sm_sid", session);
      }
      const utm = new URLSearchParams(location.search).get("utm_source") ?? "";
      const payload = JSON.stringify({ v: visitor, s: session, p: pathname, ref: document.referrer, utm, n: isNew });
      navigator.sendBeacon("/api/track", new Blob([payload], { type: "application/json" }));
    } catch {
      // Analytics must never get in the way of shopping.
    }
  }, [pathname]);
  return null;
}
