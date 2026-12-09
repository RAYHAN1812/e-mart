export const permissions = [
  "products.read",
  "products.write",
  "inventory.read",
  "inventory.write",
  "orders.read",
  "orders.write",
  "orders.refund",
  "customers.read",
  "customers.write",
  "marketing.read",
  "marketing.write",
  "content.write",
  "reviews.moderate",
  "reports.read",
  "settings.read",
  "settings.write",
  "staff.manage",
  "audit.read",
] as const;
export type Permission = (typeof permissions)[number];

export const staffRoles = [
  "super_admin",
  "administrator",
  "order_manager",
  "product_manager",
  "marketing_manager",
  "support_agent",
] as const;
export type StaffRole = (typeof staffRoles)[number];

export type StaffContext = { userId: string; email: string | null; role: StaffRole; permissions: Permission[] };

export function can(ctx: StaffContext | null, perm: Permission): boolean {
  return !!ctx && ctx.permissions.includes(perm);
}
