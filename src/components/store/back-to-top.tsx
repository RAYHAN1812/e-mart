"use client";
import { ArrowUp } from "lucide-react";

export function BackToTop() {
  return (
    <button
      type="button"
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        })
      }
      className="group inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 px-4 py-2 text-sm transition-colors hover:bg-primary-foreground hover:text-primary"
    >
      <ArrowUp className="size-4 transition-transform group-hover:-translate-y-0.5" aria-hidden="true" />
      Back to top
    </button>
  );
}
