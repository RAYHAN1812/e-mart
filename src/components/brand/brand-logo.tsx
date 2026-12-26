import Image from "next/image";
import type { Brand } from "@/config/brand";
import { cn } from "@/lib/utils";
import { BrandMark } from "./brand-mark";

export function BrandLogo({
  brand,
  className,
  inverted = false,
}: {
  brand: Brand;
  className?: string;
  inverted?: boolean;
}) {
  if (brand.logo.wordmarkUrl) {
    return (
      <Image
        src={brand.logo.wordmarkUrl}
        alt={brand.logo.alt}
        width={160}
        height={40}
        className={cn("h-9 w-auto", className)}
        loading="eager"
      />
    );
  }
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-2.5", className)}>
      <BrandMark title="" name={brand.name} src={brand.logo.markUrl} />
      <span
        className={cn(
          "font-display font-bold tracking-[-0.02em]",
          // A long name takes two smaller lines on a phone, so the cart button beside it stays on the screen.
          brand.name.length > 14
            ? "line-clamp-2 text-base leading-tight sm:text-[1.6rem] sm:leading-none"
            : "text-[1.6rem] leading-none",
          inverted ? "text-primary-foreground" : "text-primary",
        )}
      >
        {brand.name.replace(/\s*Mart$/i, "")}
        {/mart$/i.test(brand.name) ? (
          <>
            {" "}
            <span className="inline-block rounded-md bg-accent px-2 py-1 text-[0.85em] leading-[0.9] text-accent-foreground">
              Mart
            </span>
          </>
        ) : null}
      </span>
    </span>
  );
}
