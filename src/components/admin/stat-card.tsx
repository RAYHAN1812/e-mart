import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** Icon-chip colours per card; fixed palette so each measure keeps its colour everywhere on the dashboard. */
const TONES = {
  sky: "bg-sky-100 text-sky-700",
  violet: "bg-violet-100 text-violet-700",
  indigo: "bg-indigo-100 text-indigo-700",
  cyan: "bg-cyan-100 text-cyan-700",
  emerald: "bg-emerald-100 text-emerald-700",
  green: "bg-green-100 text-green-700",
  amber: "bg-amber-100 text-amber-700",
  blue: "bg-blue-100 text-blue-700",
  teal: "bg-teal-100 text-teal-700",
  rose: "bg-rose-100 text-rose-700",
} as const;
export type StatTone = keyof typeof TONES;

export function StatCard({
  label,
  value,
  detail,
  trend,
  accent,
  href,
  icon: Icon,
  tone,
}: {
  /** Legacy: Tailwind classes for a coloured card (background, text, border). */
  accent?: string;
  href?: string;
  label: string;
  value: string;
  detail?: string;
  icon?: LucideIcon;
  tone?: StatTone;
  trend?: { direction: "up" | "down"; text: string };
}) {
  const body = (
    <div
      className={cn(
        // On a phone the figure gets the full width below the icon and label, so a large amount isn't cut off.
        "grid h-full grid-cols-[auto_1fr] content-start items-center gap-x-2.5 rounded-xl border p-3.5 shadow-xs transition sm:gap-x-3 sm:p-4",
        accent ?? "bg-card",
        href && "hover:-translate-y-0.5 hover:shadow-md focus-visible:ring-2",
      )}
    >
      {Icon ? (
        <span
          className={cn(
            "grid size-7 shrink-0 place-items-center rounded-lg sm:row-span-2 sm:size-10 sm:self-start",
            TONES[tone ?? "sky"],
          )}
          aria-hidden="true"
        >
          <Icon className="size-4 sm:size-5" />
        </span>
      ) : null}
      <p
        className={cn(
          "text-xs leading-tight sm:text-[13px]",
          Icon ? "col-start-2" : "col-span-2",
          accent ? "opacity-80" : "text-muted-foreground",
        )}
      >
        {label}
      </p>
      <div className={cn("col-span-2 mt-1.5 min-w-0 sm:mt-0.5", Icon && "sm:col-span-1 sm:col-start-2")}>
        <p className="tabular truncate text-xl font-semibold tracking-tight sm:text-2xl">{value}</p>
        {trend || detail ? (
          <p className="mt-0.5 text-xs text-muted-foreground">
            {trend ? (
              <span className={cn("font-medium", trend.direction === "up" ? "text-success" : "text-destructive")}>
                {trend.text}
              </span>
            ) : null}
            {trend && detail ? " " : null}
            {detail}
          </p>
        ) : null}
      </div>
    </div>
  );
  return href ? (
    <Link href={href} className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring">
      {body}
    </Link>
  ) : (
    body
  );
}
