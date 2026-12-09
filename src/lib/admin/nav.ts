import type { Permission } from "@/lib/auth/permissions";

export type NavItem = { href: string; label: string; icon: string; perm: Permission | null };
export type NavGroup = { label: string; items: NavItem[] };

/** Sidebar entries. Each one is shown only to staff with its permission (null: all staff); pages check again. */
export const adminNav: NavGroup[] = [
  {
    label: "বিক্রি",
    items: [
      { href: "/admin", label: "ড্যাশবোর্ড", icon: "home", perm: null },
      { href: "/admin/orders", label: "অর্ডার", icon: "orders", perm: "orders.read" },
      { href: "/admin/incomplete-orders", label: "অসম্পূর্ণ অর্ডার", icon: "incomplete", perm: "orders.read" },
      { href: "/admin/customers", label: "গ্রাহক", icon: "customers", perm: "customers.read" },
      { href: "/admin/refunds", label: "রিটার্ন ও রিফান্ড", icon: "refunds", perm: "orders.read" },
    ],
  },
  {
    label: "ক্যাটালগ",
    items: [
      { href: "/admin/products", label: "পণ্য", icon: "products", perm: "products.read" },
      { href: "/admin/categories", label: "ক্যাটাগরি", icon: "categories", perm: "products.read" },
      { href: "/admin/brands", label: "ব্র্যান্ড", icon: "brands", perm: "products.read" },
      { href: "/admin/inventory", label: "স্টক", icon: "inventory", perm: "inventory.read" },
      { href: "/admin/suppliers", label: "সরবরাহকারী ও ক্রয়", icon: "suppliers", perm: "inventory.read" },
      { href: "/admin/reviews", label: "রিভিউ", icon: "reviews", perm: "reviews.moderate" },
    ],
  },
  {
    label: "প্রসার",
    items: [
      { href: "/admin/coupons", label: "কুপন", icon: "coupons", perm: "marketing.read" },
      { href: "/admin/landing-pages", label: "ল্যান্ডিং পেজ", icon: "landing", perm: "marketing.read" },
      { href: "/admin/campaigns", label: "ক্যাম্পেইন", icon: "campaigns", perm: "marketing.read" },
      { href: "/admin/content", label: "দোকানের কনটেন্ট", icon: "content", perm: "content.write" },
    ],
  },
  {
    label: "ব্যবস্থাপনা",
    items: [
      { href: "/admin/staff", label: "স্টাফ", icon: "staff", perm: "staff.manage" },
      { href: "/admin/settings", label: "সেটিংস", icon: "settings", perm: "settings.read" },
      { href: "/admin/import-export", label: "ইমপোর্ট ও এক্সপোর্ট", icon: "importexport", perm: "products.read" },
      { href: "/admin/audit", label: "কার্যক্রমের লগ", icon: "audit", perm: "audit.read" },
    ],
  },
];
