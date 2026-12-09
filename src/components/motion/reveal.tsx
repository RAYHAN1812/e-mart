"use client";
import { useEffect, useRef, type ElementType, type ReactNode } from "react";

/**
 * Marks its subtree as shown the first time it scrolls into view. Children with data-reveal
 * (and an optional style --i for stagger) rise in; see the motion section of globals.css.
 * Without JavaScript, or with reduced motion, everything is simply visible.
 */
export function Reveal({
  as: Tag = "div",
  className,
  children,
  self = false,
  id,
}: {
  id?: string;
  as?: ElementType;
  className?: string;
  children: ReactNode;
  /** Animate this element itself rather than only its data-reveal children. */
  self?: boolean;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!("IntersectionObserver" in window)) {
      el.setAttribute("data-shown", "");
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          el.setAttribute("data-shown", "");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.05 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <Tag ref={ref} id={id} className={className} data-reveal-root="" {...(self ? { "data-reveal": "" } : {})}>
      {children}
    </Tag>
  );
}
