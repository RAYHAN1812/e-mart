"use client";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";
import { SETTINGS_TABS, type SettingsTab } from "./tabs";

/** A list beside the page on computers, a row that scrolls sideways on phones. */
export function SettingsNav({ active }: { active: SettingsTab }) {
  const nav = useRef<HTMLElement>(null);
  useEffect(() => {
    const row = nav.current;
    const link = row?.querySelector<HTMLElement>('[aria-current="page"]');
    if (row && link) row.scrollLeft = link.offsetLeft - (row.clientWidth - link.offsetWidth) / 2;
  }, [active]);
  return (
    <nav
      ref={nav}
      aria-label="Settings sections"
      className="relative -mx-4 overflow-x-auto px-4 pb-1 lg:sticky lg:top-4 lg:mx-0 lg:w-56 lg:shrink-0 lg:self-start lg:overflow-visible lg:px-0"
    >
      <ul className="flex gap-1 lg:flex-col">
        {SETTINGS_TABS.map((t) => (
          <li key={t.id} className="shrink-0">
            <Link
              href={`/admin/settings?tab=${t.id}`}
              aria-current={t.id === active ? "page" : undefined}
              className={cn(
                "block rounded-md px-3 py-2 text-sm whitespace-nowrap",
                t.id === active
                  ? "bg-primary font-medium text-primary-foreground"
                  : "border bg-card hover:bg-secondary lg:border-transparent lg:bg-transparent",
              )}
            >
              {t.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
