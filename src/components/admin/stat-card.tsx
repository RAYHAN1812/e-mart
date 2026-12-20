import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  detail,
  trend,
  accent,
  href,
}: {
  /** Tailwind classes for a coloured card (background, text, border). */
  accent?: string;
  href?: string;
  label: string;
  value: string;
  detail?: string;
  trend?: { direction: "up" | "down"; text: string };
}) {
  const body = (
    <div
      className={cn(
        "h-full rounded-xl border p-4 shadow-xs transition-shadow",
        accent ?? "bg-card",
        href && "hover:shadow-md",
      )}
    >
      <p className={cn("text-[13px]", accent ? "opacity-80" : "text-muted-foreground")}>{label}</p>
      <p className="tabular mt-1.5 text-2xl font-semibold tracking-tight">{value}</p>
      {trend || detail ? (
        <p className="mt-1 text-xs text-muted-foreground">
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
  );
  return href ? (
    <a href={href} className="block">
      {body}
    </a>
  ) : (
    body
  );
}
