"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";
import {
  Activity,
  Video,
  Boxes,
  ClipboardList,
  FileText,
  FolderTree,
  History,
  ChartColumn,
  ChartNoAxesCombined,
  FileSpreadsheet,
  Megaphone,
  Tags,
  Truck,
  Undo2,
  PhoneCall,
  LayoutDashboard,
  MessageSquareText,
  Package,
  Settings,
  ShieldCheck,
  TicketPercent,
  Users,
} from "lucide-react";
import type { NavGroup } from "@/lib/admin/nav";
import { cn } from "@/lib/utils";

const icons = {
  home: LayoutDashboard,
  orders: ClipboardList,
  customers: Users,
  products: Package,
  categories: FolderTree,
  inventory: Boxes,
  reviews: MessageSquareText,
  coupons: TicketPercent,
  content: FileText,
  staff: ShieldCheck,
  settings: Settings,
  audit: History,
  incomplete: PhoneCall,
  landing: Megaphone,
  refunds: Undo2,
  brands: Tags,
  suppliers: Truck,
  campaigns: ChartColumn,
  importexport: FileSpreadsheet,
  analytics: Activity,
  reports: ChartNoAxesCombined,
  video: Video,
} as const;

export function AdminSidebarNav({ groups }: { groups: NavGroup[] }) {
  return (
    <Suspense fallback={<Nav groups={groups} path={null} />}>
      <ActiveNav groups={groups} />
    </Suspense>
  );
}

function ActiveNav({ groups }: { groups: NavGroup[] }) {
  return <Nav groups={groups} path={usePathname()} />;
}

function Nav({ groups, path }: { groups: NavGroup[]; path: string | null }) {
  return (
    <nav aria-label="Admin" className="space-y-5">
      {groups.map((g) => (
        <div key={g.label}>
          <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{g.label}</p>
          <ul className="space-y-0.5">
            {g.items.map((i) => {
              const Icon = icons[i.icon as keyof typeof icons] ?? LayoutDashboard;
              const active = !!path && (i.href === "/admin" ? path === "/admin" : path.startsWith(i.href));
              return (
                <li key={i.href}>
                  <Link
                    href={i.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm",
                      active ? "bg-primary text-primary-foreground" : "text-foreground/80 hover:bg-secondary",
                    )}
                  >
                    <Icon className="size-4" aria-hidden="true" />
                    {i.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/**
 * Mobile/tablet admin menu. Closes as soon as any link inside it is chosen, so the page opens
 * with the menu out of the way. Escape and a tap outside close it too. Desktop uses the fixed sidebar and never renders this.
 */
export function MobileNavDrawer({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      ref.current?.querySelector("summary")?.focus();
    };
    const press = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", key);
    document.addEventListener("pointerdown", press);
    return () => {
      document.removeEventListener("keydown", key);
      document.removeEventListener("pointerdown", press);
    };
  }, [open]);
  return (
    <details
      ref={ref}
      className="relative lg:hidden"
      open={open}
      onToggle={(e) => setOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="cursor-pointer list-none rounded-md border px-3 py-1.5 text-sm">Menu</summary>
      <div
        className="absolute top-10 left-0 max-h-[calc(100dvh-4rem)] w-64 overflow-y-auto overscroll-contain rounded-lg border bg-card p-3 shadow-lg"
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a[href]")) setOpen(false);
        }}
      >
        {children}
      </div>
    </details>
  );
}
