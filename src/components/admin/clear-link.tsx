import Link from "next/link";

/** Takes the filters of a list away. Only there while one is set. */
export function ClearLink({ href, show }: { href: string; show: boolean }) {
  return show ? (
    <Link href={href} className="h-9 px-2 text-sm leading-9 text-muted-foreground hover:text-foreground">
      Clear
    </Link>
  ) : null;
}
