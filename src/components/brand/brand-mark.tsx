import { cn } from "@/lib/utils";

/**
 * Fallback monogram used until an admin uploads a logo: a P whose bowl is a
 * scalloped market awning. Colours come from the brand CSS variables.
 */
export function BrandMark({ className, title }: { className?: string; title: string }) {
  return (
    <svg viewBox="0 0 40 40" role="img" aria-label={title} className={cn("size-9", className)}>
      <rect width="40" height="40" rx="10" fill="var(--brand-primary)" />
      <path
        d="M12 31V9h10.5a7.5 7.5 0 0 1 0 15H12"
        fill="none"
        stroke="var(--brand-primary-foreground)"
        strokeWidth="3.2"
        strokeLinejoin="round"
      />
      <path
        d="M12 24h3.75a1.9 1.9 0 0 0 3.75 0a1.9 1.9 0 0 0 3.75 0a1.9 1.9 0 0 0 3.75 0"
        fill="none"
        stroke="var(--brand-accent)"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
