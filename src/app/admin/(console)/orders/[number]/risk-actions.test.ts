import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const auth = vi.hoisted(() => ({ requirePermission: vi.fn() }));
vi.mock("@/lib/auth/session", () => auth);
const svc = vi.hoisted(() => ({ runFraudCheck: vi.fn(async () => ({ state: "error" })) }));
vi.mock("@/lib/admin/fraudchecker", () => svc);
vi.mock("@/lib/admin/risk-check", () => ({ runRiskCheck: vi.fn(), runExternalSteadfastCheck: vi.fn() }));

import { checkFraudRisk } from "./risk-actions";

beforeEach(() => {
  vi.clearAllMocks();
  auth.requirePermission.mockResolvedValue(undefined);
});

describe("FraudChecker server action", () => {
  it("requires the orders.write permission (risk visibility) before doing anything", async () => {
    auth.requirePermission.mockRejectedValue(new Error("forbidden"));
    await expect(checkFraudRisk("01712345678")).rejects.toThrow("forbidden");
    expect(svc.runFraudCheck).not.toHaveBeenCalled();
    expect(auth.requirePermission).toHaveBeenCalledWith("orders.write");
  });
  it("passes the phone through to the server-side check", async () => {
    await checkFraudRisk("01712345678");
    expect(svc.runFraudCheck).toHaveBeenCalledWith("01712345678");
  });
});
