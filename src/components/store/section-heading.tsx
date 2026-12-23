import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function SectionHeading({
  title,
  href,
  linkLabel = "View all",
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
  if (!title && !href && !aside && !note) return null;
  return (
    <div data-reveal="" className={cn("mb-3 flex items-end justify-between gap-4 sm:mb-4", className)}>
      <div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {title ? <h2 className="font-display text-xl leading-tight font-bold sm:text-2xl">{title}</h2> : null}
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
