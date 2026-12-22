"use client";
import { useEffect } from "react";

const TEXT = "You have unsaved changes. Leave without saving?";

/** Asks before a page with unsaved changes is closed, refreshed or left through a link. */
export function useUnsavedWarning(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const unload = (e: BeforeUnloadEvent) => e.preventDefault();
    // Links inside the app don't unload the page. Listening on window, before React, lets the click be stopped in time.
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      const url = new URL(a.href, location.href);
      const samePage = url.origin === location.origin && url.pathname === location.pathname;
      if (samePage && url.search === location.search) return;
      // Leaving the site altogether is covered by beforeunload.
      if (url.origin !== location.origin) return;
      if (!window.confirm(TEXT)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("click", click, true);
    };
  }, [dirty]);
}
