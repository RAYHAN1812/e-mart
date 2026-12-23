"use client";
import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Header that stays on screen and tightens, with a frosted backdrop, once the page scrolls. */
export function StickyHeader({
  children,
  sticky = true,
  colors,
}: {
  children: ReactNode;
  /** False: the header scrolls away with the page. */
  sticky?: boolean;
  colors?: CSSProperties;
}) {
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
        "group/header z-40 bg-background transition-shadow duration-200",
        sticky ? "sticky top-0" : "relative",
        sticky && scrolled && "shadow-[0_4px_16px_-8px_rgb(0_0_0/0.25)]",
      )}
      style={colors}
    >
      {children}
    </header>
  );
}
