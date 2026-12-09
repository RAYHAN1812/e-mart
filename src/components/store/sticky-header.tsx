"use client";
import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Header that stays on screen and tightens, with a frosted backdrop, once the page scrolls. */
export function StickyHeader({ children }: { children: ReactNode }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <header
      data-scrolled={scrolled || undefined}
      className={cn(
        "group/header sticky top-0 z-40 bg-background transition-shadow duration-200",
        scrolled && "shadow-[0_4px_16px_-8px_rgb(0_0_0/0.25)]",
      )}
    >
      {children}
    </header>
  );
}
