import type { Permission } from "@/lib/auth/permissions";

export type NavItem = { href: string; label: string; icon: string; perm: Permission | null };
export type NavGroup = { label: string; items: NavItem[] };

/**
 * Brands, Inventory, Suppliers, Reviews, Video studio and Campaigns have no entry (owner's request, Dec 2026). Their pages
 * and data are kept, so an entry here brings one back.
 */
/** Sidebar entries. Each one is shown only to staff with its permission (null: all staff); pages check again. */
export const adminNav: NavGroup[] = [
  {
    label: "Revenue",
    items: [
      { href: "/admin", label: "Dashboard", icon: "home", perm: null },
      { href: "/admin/orders", label: "Orders", icon: "orders", perm: "orders.read" },
      { href: "/admin/incomplete-orders", label: "Incomplete orders", icon: "incomplete", perm: "orders.read" },
      { href: "/admin/couriers", label: "Couriers", icon: "orders", perm: "orders.read" },
      { href: "/admin/phone-history", label: "Customer history", icon: "customers", perm: "orders.read" },
      { href: "/admin/customers", label: "Customers", icon: "customers", perm: "customers.read" },
      { href: "/admin/refunds", label: "Returns & refunds", icon: "refunds", perm: "orders.read" },
    ],
  },
  {
    label: "Catalog",
    items: [
      { href: "/admin/products", label: "Products", icon: "products", perm: "products.read" },
      { href: "/admin/categories", label: "Categories", icon: "categories", perm: "products.read" },
    ],
  },
  {
    label: "Grow",
    items: [
      { href: "/admin/coupons", label: "Coupons", icon: "coupons", perm: "marketing.read" },
      { href: "/admin/landing-pages", label: "Landing pages", icon: "landing", perm: "marketing.read" },
      { href: "/admin/analytics", label: "Live analytics", icon: "analytics", perm: "reports.read" },
      { href: "/admin/content", label: "Storefront content", icon: "content", perm: "content.write" },
    ],
  },
  {
    label: "Manage",
    items: [
      { href: "/admin/staff", label: "Staff", icon: "staff", perm: "staff.manage" },
      { href: "/admin/settings", label: "Settings", icon: "settings", perm: "settings.read" },
      { href: "/admin/import-export", label: "Import & export", icon: "importexport", perm: "products.read" },
      { href: "/admin/audit", label: "Audit log", icon: "audit", perm: "audit.read" },
    ],
  },
];
