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
        priority
      />
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <BrandMark title={brand.logo.alt} />
      <span
        className={cn(
          "font-display text-[1.6rem] leading-none font-bold tracking-[-0.02em]",
          inverted ? "text-primary-foreground" : "text-primary",
        )}
        aria-hidden="true"
      >
        {brand.name}
      </span>
    </span>
  );
}
