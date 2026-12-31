import Image from "next/image";
import { cn } from "@/lib/utils";

/**
 * The store's small logo picture. An admin-uploaded mark is shown as it is; until one is uploaded the mark is the first
 * letter of the store name, so a new store never shows another store's picture.
 */
export function BrandMark({
  className,
  title,
  src,
  name = title,
}: {
  className?: string;
  /** Read out by screen readers; empty where the store name stands beside the mark. */
  title: string;
  src?: string | null;
  /** The store name the letter comes from. */
  name?: string;
}) {
  if (!src) {
    const letter = (name.trim()[0] ?? "").toUpperCase();
    return (
      <span
        role={title ? "img" : undefined}
        aria-label={title || undefined}
        aria-hidden={title ? undefined : true}
        // Beside the store name the letter is only a picture, so it is drawn by CSS and never read as text.
        data-letter={title ? undefined : letter}
        className={cn(
          "inline-flex size-10 shrink-0 items-center justify-center rounded-md bg-primary font-semibold text-primary-foreground",
          !title && "before:content-[attr(data-letter)]",
          className,
        )}
      >
        {title ? letter : null}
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
