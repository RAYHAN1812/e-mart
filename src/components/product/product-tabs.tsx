"use client";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { langOf } from "@/lib/bn";
import { cn } from "@/lib/utils";

export type ProductTab = { id: string; label: string; content: ReactNode };

/** Tabs under the product image: details (with delivery and returns) and reviews. Arrow keys move between tabs. */
export function ProductTabs({ tabs, className }: { tabs: ProductTab[]; className?: string }) {
  const [active, setActive] = useState(tabs[0]?.id);
  const base = useId();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const box = useRef<HTMLDivElement>(null);

  // A link to #reviews (from the star rating) opens that tab and scrolls to it.
  useEffect(() => {
    const open = () => {
      const id = window.location.hash.slice(1);
      if (!tabs.some((t) => t.id === id)) return;
      setActive(id);
      box.current?.scrollIntoView({ block: "start" });
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [tabs]);

  const onKey = (e: KeyboardEvent, i: number) => {
    const next = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const j = (next + tabs.length) % tabs.length;
    setActive(tabs[j].id);
    refs.current[j]?.focus();
  };

  return (
    <div ref={box} className={cn("scroll-mt-4 rounded-lg border bg-card", className)}>
      <div role="tablist" aria-label="Product information" className="flex overflow-x-auto border-b">
        {tabs.map((t, i) => {
          const selected = t.id === active;
          return (
            <button
              key={t.id}
              ref={(el) => {
                refs.current[i] = el;
              }}
              type="button"
              role="tab"
              lang={langOf(t.label)}
              id={`${base}-tab-${t.id}`}
              aria-selected={selected}
              aria-controls={`${base}-panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActive(t.id)}
              onKeyDown={(e) => onKey(e, i)}
              className={cn(
                "-mb-px shrink-0 border-b-2 px-4 py-3 font-sans text-sm font-semibold whitespace-nowrap transition-colors sm:px-6 sm:text-base",
                selected
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {t.label}
            </button>
          );
        })}
      </div>
      {tabs.map((t) => (
        <div
          key={t.id}
          role="tabpanel"
          id={`${base}-panel-${t.id}`}
          aria-labelledby={`${base}-tab-${t.id}`}
          hidden={t.id !== active}
          className="p-4 sm:p-6"
        >
          {t.content}
        </div>
      ))}
    </div>
  );
}
