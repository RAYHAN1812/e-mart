import { cn } from "@/lib/utils";

export function StatCard({
  label,
  value,
  detail,
  trend,
}: {
  label: string;
  value: string;
  detail?: string;
  trend?: { direction: "up" | "down"; text: string };
}) {
  return (
    <div className="rounded-lg border bg-card p-4">
      <p className="text-[13px] text-muted-foreground">{label}</p>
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
}
