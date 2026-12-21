import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const auth = vi.hoisted(() => ({ requirePermission: vi.fn() }));
vi.mock("@/lib/auth/session", () => auth);
const svc = vi.hoisted(() => ({
  peekFraudCheck: vi.fn(async () => ({ state: "none" })),
  runFraudCheck: vi.fn(async () => ({ state: "none" })),
}));
vi.mock("@/lib/admin/fraudchecker", () => svc);
vi.mock("@/lib/admin/risk-check", () => ({
  runRiskCheck: vi.fn(),
  runExternalSteadfastCheck: vi.fn(),
}));

import { checkFraudRisk, peekFraudCheck } from "./risk-actions";

beforeEach(() => {
  vi.clearAllMocks();
  auth.requirePermission.mockResolvedValue(undefined);
});

describe("FraudChecker server actions", () => {
  it("require the orders.read permission before doing anything", async () => {
    auth.requirePermission.mockRejectedValue(new Error("forbidden"));
    await expect(peekFraudCheck("01712345678")).rejects.toThrow("forbidden");
    await expect(checkFraudRisk("01712345678")).rejects.toThrow("forbidden");
    expect(svc.peekFraudCheck).not.toHaveBeenCalled();
    expect(svc.runFraudCheck).not.toHaveBeenCalled();
    expect(auth.requirePermission).toHaveBeenCalledWith("orders.read");
  });
  it("pass the phone through, and only a literal true counts as refresh", async () => {
    await checkFraudRisk("01712345678");
    await checkFraudRisk("01712345678", true);
    await checkFraudRisk("01712345678", "yes" as unknown as boolean);
    expect(svc.runFraudCheck.mock.calls).toEqual([
      ["01712345678", false],
      ["01712345678", true],
      ["01712345678", false],
    ]);
  });
});
