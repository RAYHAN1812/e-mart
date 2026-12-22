"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import { Home, LayoutGrid, Search, ShoppingBag, Truck } from "lucide-react";
import { useCartCount } from "@/lib/stores/cart";
import { cn } from "@/lib/utils";

const tabs = [
  { href: "/", label: "Home", icon: Home },
  { href: "/categories", label: "Categories", icon: LayoutGrid },
  { href: "/search", label: "Search", icon: Search },
  { href: "/cart", label: "Cart", icon: ShoppingBag },
  { href: "/track-order", label: "Track", icon: Truck },
];

/** The active tab depends on the URL, which dynamic routes only know at request time, so it streams in. */
export function MobileTabBar() {
  return (
    <Suspense fallback={<TabBar path={null} />}>
      <ActiveTabBar />
    </Suspense>
  );
}

function ActiveTabBar() {
  return <TabBar path={usePathname()} />;
}

function TabBar({ path }: { path: string | null }) {
  const count = useCartCount();
  if (path?.startsWith("/checkout")) return null;
  return (
    <nav
      aria-label="Bottom menu"
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul className="grid grid-cols-5">
        {tabs.map(({ href, label, icon: Icon }) => {
          // While being built, a later page of the home page's list knows itself as /home/2 (see next.config.ts).
          const active = !!path && (href === "/" ? path === "/" || path.startsWith("/home/") : path.startsWith(href));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "relative flex flex-col items-center gap-0.5 py-2 text-[11px]",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="size-5" aria-hidden="true" />
                {label}
                {href === "/cart" && count > 0 ? (
                  <span className="tabular absolute top-1 left-1/2 ml-1.5 rounded-full bg-sale px-1 text-[10px] leading-4 font-semibold text-white">
                    {count}
                  </span>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
