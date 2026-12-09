import { discountPercent, formatBDT, type Paisa } from "@/lib/money";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

export function Price({
  price,
  compareAt,
  size = "md",
  className,
}: {
  price: Paisa;
  compareAt?: Paisa | null;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const off = compareAt ? discountPercent(compareAt, price) : 0;
  return (
    <div className={cn("tabular flex flex-wrap items-baseline gap-x-2", className)}>
      <span
        className={cn(
          "font-semibold text-foreground",
          size === "lg" ? "text-2xl" : size === "md" ? "text-base" : "text-sm",
        )}
      >
        {formatBDT(price)}
      </span>
      {off > 0 && compareAt ? (
        <>
          <s className="text-sm text-muted-foreground">{formatBDT(compareAt)}</s>
          <span className="text-sm font-medium text-sale">{bnNum(off)}% ছাড়</span>
        </>
      ) : null}
    </div>
  );
}
