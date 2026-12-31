import Link from "next/link";
import { Suspense } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { AdminSidebarNav, MobileNavDrawer } from "@/components/admin/sidebar";
import { Toaster } from "@/components/store/toaster";
import { Skeleton } from "@/components/ui/skeleton";
import { adminNav } from "@/lib/admin/nav";
import { getBrand } from "@/lib/brand/get-brand";
import { can } from "@/lib/auth/permissions";
import { getStaffContext } from "@/lib/auth/session";
import { redirect } from "next/navigation";
import { staffSignOut } from "../staff-actions";

const roleLabel: Record<string, string> = {
  super_admin: "Super Admin",
  administrator: "Administrator",
  order_manager: "Order Manager",
  product_manager: "Product Manager",
  marketing_manager: "Marketing Manager",
  support_agent: "Customer Support",
};

/** The store's own mark beside "Admin", so each store's staff see their own logo. */
async function AdminBrandMark() {
  const brand = await getBrand();
  return <BrandMark className="size-7" title={brand.name} src={brand.logo.markUrl} />;
}

export default function ConsoleLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh">
      <aside
        aria-label="Admin menu"
        className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card px-3 py-4 lg:flex"
      >
        <Link href="/admin" className="mb-6 flex items-center gap-2 px-2.5 font-semibold">
          <Suspense fallback={<span className="size-7" />}>
            <AdminBrandMark />
          </Suspense>{" "}
          Admin
        </Link>
        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto overscroll-contain px-1 pb-4">
          <Suspense fallback={<Skeleton className="h-96" />}>
            <StaffNav />
          </Suspense>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-4 border-b bg-card/95 px-4 backdrop-blur sm:px-6">
          <MobileNavDrawer>
            <Suspense fallback={null}>
              <StaffNav />
            </Suspense>
          </MobileNavDrawer>
          <Link href="/" className="text-sm text-muted-foreground hover:text-foreground" target="_blank">
            View store
          </Link>
          <Suspense fallback={null}>
            <StaffMenu />
          </Suspense>
        </header>
        <main id="main" className="flex-1 px-4 py-6 sm:px-6">
          <Suspense fallback={<Skeleton className="h-96" />}>{children}</Suspense>
        </main>
      </div>
      <Toaster />
    </div>
  );
}

async function StaffNav() {
  const ctx = await getStaffContext();
  if (!ctx) redirect("/admin/login");
  const groups = adminNav
    .map((g) => ({ ...g, items: g.items.filter((i) => i.perm === null || can(ctx, i.perm)) }))
    .filter((g) => g.items.length);
  return <AdminSidebarNav groups={groups} />;
}

async function StaffMenu() {
  const ctx = await getStaffContext();
  if (!ctx) return null;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="hidden text-right sm:block">
        <span className="block leading-tight">{ctx.email}</span>
        <span className="block text-xs text-muted-foreground">{roleLabel[ctx.role] ?? ctx.role}</span>
      </span>
      <form action={staffSignOut}>
        <button type="submit" className="rounded-md border px-3 py-1.5 hover:bg-secondary">
          Sign out
        </button>
      </form>
    </div>
  );
}
