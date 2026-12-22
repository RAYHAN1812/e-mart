"use client";
import { useEffect, useEffectEvent, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

type Props = {
  onClose: () => void;
  /** What a screen reader calls it. */
  label: string;
  className?: string;
  backdropClassName?: string;
  children: ReactNode;
};

const TAB_STOPS =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex="0"]';

/**
 * A panel over the page: the phone menu, the filters, the enlarged photo. While it is open the page behind it stays put
 * and is out of reach of the Tab key and of screen readers. Escape and a tap beside the panel close it, and the focus
 * goes back to the button that opened it.
 *
 * Written by hand on purpose. A native <dialog>, `inert` and the usual dialog libraries change a property that every
 * element of the page inherits, and a cheap phone then needs a third of a second to restyle the page (docs/SPEED.md).
 */
export function Modal({ open, ...panel }: Props & { open: boolean }) {
  return open ? createPortal(<Panel {...panel} />, document.body) : null;
}

function Panel({ onClose, label, className, backdropClassName, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const close = useEffectEvent(onClose);

  useEffect(() => {
    const page = document.documentElement;
    const opener = document.activeElement as HTMLElement | null;
    const behind = [...document.body.children].filter(
      (e) => e !== root.current && !e.hasAttribute("aria-hidden") && !e.matches("script, style, next-route-announcer"),
    );
    const { overflow, scrollbarGutter } = page.style;

    behind.forEach((e) => e.setAttribute("aria-hidden", "true"));
    // Keeps the space of a visible scroll bar, so the page doesn't move sideways on a computer.
    if (window.innerWidth > page.clientWidth) page.style.scrollbarGutter = "stable";
    page.style.overflow = "hidden";
    panel.current?.focus({ preventScroll: true });

    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return close();
      if (e.key !== "Tab" || !panel.current) return;
      const stops = [...panel.current.querySelectorAll<HTMLElement>(TAB_STOPS)].filter(
        (s) => s.getClientRects().length,
      );
      const at = document.activeElement;
      const edge = e.shiftKey ? stops[0] : stops.at(-1);
      if (at !== edge && at !== panel.current && panel.current.contains(at)) return;
      e.preventDefault();
      (e.shiftKey ? stops.at(-1) : stops[0])?.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      behind.forEach((e) => e.removeAttribute("aria-hidden"));
      Object.assign(page.style, { overflow, scrollbarGutter });
      opener?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <div ref={root} className="theme-store fixed inset-0 z-50 touch-pinch-zoom">
      <div
        aria-hidden="true"
        onClick={onClose}
        className={cn("absolute inset-0 animate-in bg-black/40 fade-in-0", backdropClassName)}
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn("absolute overscroll-contain outline-none", className)}
      >
        {children}
      </div>
    </div>
  );
}
