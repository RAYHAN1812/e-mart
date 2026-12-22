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

/**
 * Delivery-risk and fraud-check details (history numbers, provider answers, why a checkout was held) are shown only to
 * staff who can act on orders. Reuses the existing `orders.write` permission, so no new role setup is needed:
 * Super Admin, Administrator and Order Manager see it; Support Agent, Product and Marketing managers do not.
 */
export const RISK_PERMISSION: Permission = "orders.write";
export const canViewRisk = (ctx: StaffContext | null): boolean => can(ctx, RISK_PERMISSION);
