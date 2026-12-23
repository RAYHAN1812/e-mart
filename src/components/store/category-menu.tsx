import Link from "next/link";
import { ChevronDown, Menu } from "lucide-react";
import type { Category } from "@/lib/catalog/types";

/**
 * Desktop mega menu: opens on hover or keyboard focus (focus-within), no JavaScript needed.
 * Shows each top-level category with its subcategories.
 */
export function CategoryMenu({ categories }: { categories: Category[] }) {
  const roots = categories.filter((c) => !c.parent_id).slice(0, 8);
  const kids = (id: string) => categories.filter((c) => c.parent_id === id).slice(0, 6);
  return (
    <div className="group/menu relative">
      <Link
        href="/categories"
        className="flex h-10 items-center gap-2 pr-3 pl-1 text-sm font-semibold transition-opacity hover:opacity-80"
        aria-haspopup="true"
      >
        <Menu className="size-5" aria-hidden="true" />
        All categories
        <ChevronDown
          className="size-4 transition-transform duration-300 group-focus-within/menu:rotate-180 group-hover/menu:rotate-180"
          aria-hidden="true"
        />
      </Link>
      <div className="invisible absolute top-full left-0 z-50 [transform:translateY(6px)] pt-1 text-foreground opacity-0 transition-[opacity,transform,visibility] duration-200 group-focus-within/menu:visible group-focus-within/menu:[transform:none] group-focus-within/menu:opacity-100 group-hover/menu:visible group-hover/menu:[transform:none] group-hover/menu:opacity-100">
        <div
          style={{ "--primary": "var(--brand-primary)" } as React.CSSProperties}
          className="grid w-[min(860px,calc(100vw-3rem))] grid-cols-4 gap-x-6 gap-y-6 rounded-b-lg border bg-background p-6 shadow-[0_24px_60px_-20px_rgb(0_60_38/0.35)]"
        >
          {roots.map((root) => (
            <div key={root.id}>
              <Link
                prefetch={false}
                href={`/c/${root.slug}`}
                className="font-display text-lg font-medium transition-colors hover:text-primary"
              >
                {root.name}
              </Link>
              <ul className="mt-2 space-y-1.5 text-sm text-muted-foreground">
                {kids(root.id).map((k) => (
                  <li key={k.id}>
                    <Link prefetch={false} href={`/c/${k.slug}`} className="transition-colors hover:text-foreground">
                      {k.name}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link
                    prefetch={false}
                    href={`/c/${root.slug}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    All {root.name} Go
                  </Link>
                </li>
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
