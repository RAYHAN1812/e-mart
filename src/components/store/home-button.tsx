import Link from "next/link";
import { House } from "lucide-react";

/** A clear way back to the homepage from listing pages. */
export function HomeButton() {
  return (
    <Link
      href="/"
      className="inline-flex h-9 items-center gap-2 rounded-md border border-primary px-3 text-sm font-medium text-primary hover:bg-primary/5"
    >
      <House className="size-4" aria-hidden="true" />
      Back to homepage
    </Link>
  );
}
