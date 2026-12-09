import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function Rating({ value, count, className }: { value: number; count: number; className?: string }) {
  const rounded = Math.round(value * 2) / 2;
  return (
    <div className={cn("flex items-center gap-1 text-xs text-muted-foreground", className)}>
      <span className="flex" aria-hidden="true">
        {[1, 2, 3, 4, 5].map((i) => (
          <Star
            key={i}
            className={cn("size-3.5", i <= rounded ? "fill-accent stroke-accent" : "fill-none stroke-input")}
          />
        ))}
      </span>
      <span className="sr-only">{value.toFixed(1)} out of 5,</span>
      <span className="tabular">({count})</span>
    </div>
  );
}
