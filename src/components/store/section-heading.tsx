import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SectionHeading({
  title,
  href,
  linkLabel = "সব দেখুন",
  aside,
  note,
  className,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  aside?: ReactNode;
  /** One short line under the title. */
  note?: string;
  className?: string;
}) {
  return (
    <div data-reveal="" className={cn("mb-6 flex items-end justify-between gap-4", className)}>
      <div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <h2 className="font-display text-[1.75rem] leading-tight font-medium tracking-[-0.02em] sm:text-4xl">
            {title}
          </h2>
          {aside}
        </div>
        {note ? <p className="mt-1.5 text-sm text-muted-foreground sm:text-base">{note}</p> : null}
      </div>
      {href ? (
        <Link
          href={href}
          className="group/all inline-flex shrink-0 items-center gap-2 rounded-full border border-input px-4 py-2 text-sm font-medium transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
        >
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
