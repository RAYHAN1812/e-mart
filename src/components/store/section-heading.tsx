import Link from "next/link";
import type { ReactNode } from "react";

export function SectionHeading({
  title,
  href,
  linkLabel = "View all",
  aside,
}: {
  title: string;
  href?: string;
  linkLabel?: string;
  aside?: ReactNode;
}) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
        <h2 className="font-display text-2xl font-medium tracking-[-0.01em] sm:text-3xl">{title}</h2>
        {aside}
      </div>
      {href ? (
        <Link href={href} className="shrink-0 text-sm font-medium text-primary underline-offset-4 hover:underline">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  );
}
