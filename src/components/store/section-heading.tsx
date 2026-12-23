import Link from "next/link";
import type { ReactNode } from "react";
import { SiteText } from "@/components/site-text";
import { cn } from "@/lib/utils";

const titleClass = "font-display text-xl leading-tight font-bold sm:text-2xl";

export function SectionHeading({
  title,
  href,
  linkLabel = "View all",
  aside,
  note,
  className,
  slot,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  aside?: ReactNode;
  /** One short line under the title. */
  note?: string;
  className?: string;
  /** The website text the title comes from, for the look staff gave it. */
  slot?: string;
}) {
  if (!title && !href && !aside && !note) return null;
  return (
    <div data-reveal="" className={cn("mb-3 flex items-end justify-between gap-4 sm:mb-4", className)}>
      <div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {title ? (
            slot ? (
              <SiteText slot={slot} as="h2" className={titleClass} />
            ) : (
              <h2 className={titleClass}>{title}</h2>
            )
          ) : null}
          {aside}
        </div>
        {note ? <p className="mt-0.5 text-sm text-muted-foreground">{note}</p> : null}
      </div>
      {href ? (
        <Link href={href} className="shrink-0 text-sm font-medium text-primary hover:underline">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
