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
        "group/header sticky top-0 z-40 border-b border-transparent bg-background/95 transition-[box-shadow,background-color,border-color] duration-300 supports-[backdrop-filter]:bg-background/80 supports-[backdrop-filter]:backdrop-blur-xl",
        scrolled && "border-border/70 shadow-[0_8px_30px_-12px_rgb(15_61_62/0.18)]",
      )}
    >
      {children}
    </header>
  );
}
