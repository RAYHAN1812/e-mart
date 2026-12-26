import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The store's small logo picture. An admin-uploaded mark is shown as it is; until one is uploaded the mark is the first
 * letter of the store name, so a new store never shows another store's picture.
 */
export function BrandMark({ className, title, src }: { className?: string; title: string; src?: string | null }) {
  if (!src) {
    const letter = (title.trim()[0] ?? "").toUpperCase();
    return (
      <span
        role={title ? "img" : undefined}
        aria-label={title || undefined}
        aria-hidden={title ? undefined : true}
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-primary font-semibold text-primary-foreground",
          className,
        )}
      >
        {letter}
      </span>
    );
  }
  return (
    <Image
      src={src}
      alt={title}
      width={72}
      height={72}
      className={cn("size-10 object-contain", className)}
      loading="eager"
    />
  );
}
