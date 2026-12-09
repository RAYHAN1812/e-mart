import { cn } from "@/lib/utils";

/**
 * Fallback mark used until an admin uploads the Sadid Mart logo: a shopping bag in brand green
 * with an orange handle and a white S. Colours come from the brand CSS variables.
 */
export function BrandMark({ className, title }: { className?: string; title: string }) {
  return (
    <svg viewBox="0 0 40 40" role="img" aria-label={title} className={cn("size-9", className)}>
      <path
        d="M14 13.5v-2a6 6 0 0 1 12 0v2"
        fill="none"
        stroke="var(--brand-accent)"
        strokeWidth="3"
        strokeLinecap="round"
      />
      <rect x="5" y="12" width="30" height="26" rx="7" fill="var(--brand-primary)" />
      <path
        d="M24.6 19.2c-.9-1.2-2.5-1.9-4.4-1.9-2.6 0-4.4 1.4-4.4 3.4 0 4.6 9 2.6 9 7.2 0 2.1-1.9 3.6-4.7 3.6-2.1 0-3.9-.9-4.9-2.3"
        fill="none"
        stroke="var(--brand-primary-foreground)"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
