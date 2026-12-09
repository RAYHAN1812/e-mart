import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * An endless horizontal band. The items are rendered twice so the loop is seamless;
 * the copy is hidden from screen readers. Pauses on hover and stops with reduced motion.
 */
export function Marquee({
  items,
  className,
  speed = 40,
  gap = "gap-10",
}: {
  items: ReactNode[];
  className?: string;
  speed?: number;
  gap?: string;
}) {
  const row = (hidden: boolean) => (
    <ul className={cn("flex shrink-0 items-center pr-10", gap)} aria-hidden={hidden || undefined}>
      {items.map((item, i) => (
        <li key={i} className="flex shrink-0 items-center">
          {item}
        </li>
      ))}
    </ul>
  );
  return (
    <div className={cn("overflow-hidden fade-x", className)}>
      <div
        className="marquee-track motion-reduce:animate-none"
        style={{ "--marquee-speed": `${speed}s` } as React.CSSProperties}
      >
        {row(false)}
        {row(true)}
      </div>
    </div>
  );
}
