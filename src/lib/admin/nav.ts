import type { Permission } from "@/lib/auth/permissions";

export type NavItem = { href: string; label: string; icon: string; perm: Permission | null };
export type NavGroup = { label: string; items: NavItem[] };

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
      { href: "/admin/brands", label: "Brands", icon: "brands", perm: "products.read" },
      { href: "/admin/inventory", label: "Inventory", icon: "inventory", perm: "inventory.read" },
      { href: "/admin/suppliers", label: "Suppliers & purchases", icon: "suppliers", perm: "inventory.read" },
      { href: "/admin/reviews", label: "Reviews", icon: "reviews", perm: "reviews.moderate" },
      { href: "/admin/customer-reviews", label: "Customer Reviews", icon: "reviews", perm: "content.write" },
    ],
  },
  {
    label: "Grow",
    items: [
      { href: "/admin/coupons", label: "Coupons", icon: "coupons", perm: "marketing.read" },
      { href: "/admin/landing-pages", label: "Landing pages", icon: "landing", perm: "marketing.read" },
      { href: "/admin/analytics", label: "Live analytics", icon: "analytics", perm: "reports.read" },
      { href: "/admin/video-studio", label: "Video studio", icon: "video", perm: "marketing.read" },
      { href: "/admin/campaigns", label: "Campaigns", icon: "campaigns", perm: "marketing.read" },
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
