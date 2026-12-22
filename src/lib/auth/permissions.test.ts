import { describe, expect, it } from "vitest";
import { canViewRisk, type Permission, type StaffContext } from "./permissions";

const ctx = (permissions: Permission[]): StaffContext => ({
  userId: "u",
  email: null,
  role: "support_agent",
  permissions,
});

describe("canViewRisk", () => {
  it("is allowed for staff who can act on orders", () => {
    expect(canViewRisk(ctx(["orders.read", "orders.write"]))).toBe(true);
  });
  it("is hidden from staff who can only read orders, and from signed-out visitors", () => {
    expect(canViewRisk(ctx(["orders.read", "customers.read"]))).toBe(false);
    expect(canViewRisk(null)).toBe(false);
  });
});
