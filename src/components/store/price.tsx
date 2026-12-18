import { discountPercent, formatBDT, type Paisa } from "@/lib/money";
import { styleCss, type TextStyle } from "@/lib/catalog/text-style";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

export function Price({
  price,
  compareAt,
  size = "md",
  className,
  textStyle,
}: {
  price: Paisa;
  compareAt?: Paisa | null;
  size?: "sm" | "md" | "lg";
  className?: string;
  textStyle?: TextStyle;
}) {
  const off = compareAt ? discountPercent(compareAt, price) : 0;
  const alignClass =
    textStyle?.align === "center" ? "justify-center" : textStyle?.align === "right" ? "justify-end" : "";
  return (
    <div
      className={cn(
        "tabular flex flex-wrap items-baseline gap-x-2.5 gap-y-1 font-sans",
        textStyle?.bg ? "inline-flex rounded-lg px-2.5 py-1" : "",
        alignClass,
        className,
      )}
      style={textStyle?.bg ? { backgroundColor: textStyle.bg } : undefined}
    >
      <span
        className={cn(
          "tracking-tight",
          textStyle?.bold === undefined ? "font-bold" : "",
          textStyle?.color ? "" : "text-foreground",
          textStyle?.size
            ? ""
            : size === "lg"
              ? "text-2xl leading-tight sm:text-3xl"
              : size === "md"
                ? "text-lg"
                : "text-sm",
        )}
        style={
          textStyle
            ? {
                ...styleCss({ ...textStyle, bg: undefined, align: undefined }),
              }
            : undefined
        }
      >
        {formatBDT(price)}
      </span>
      {off > 0 && compareAt ? (
        <>
          <s className="text-sm text-muted-foreground sm:text-base">{formatBDT(compareAt)}</s>
          <span className="rounded-full bg-sale/10 px-2.5 py-0.5 text-xs font-semibold text-sale sm:text-sm">
            {bnNum(off)}% off
          </span>
        </>
      ) : null}
    </div>
  );
}
