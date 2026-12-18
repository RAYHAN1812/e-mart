import Image from "next/image";
import { cn } from "@/lib/utils";

/** The Sadid Mart bag mark, cut from the uploaded logo. An admin-uploaded mark replaces it. */
export function BrandMark({ className, title, src }: { className?: string; title: string; src?: string | null }) {
  return (
    <Image
      src={src || "/brand/sadid-mart-mark.png"}
      alt={title}
      width={72}
      height={72}
      className={cn("size-10 object-contain", className)}
      loading="eager"
    />
  );
}
