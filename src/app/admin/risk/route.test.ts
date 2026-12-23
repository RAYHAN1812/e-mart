import { beforeEach, describe, expect, it, vi } from "vitest";
import type { StaffContext } from "@/lib/auth/permissions";

vi.mock("server-only", () => ({}));
const auth = vi.hoisted(() => ({ getStaffContext: vi.fn() }));
vi.mock("@/lib/auth/session", () => auth);
const fraud = vi.hoisted(() => ({ runFraudCheck: vi.fn(async () => ({ state: "error" })) }));
vi.mock("@/lib/admin/fraudchecker", () => fraud);
const risk = vi.hoisted(() => ({
  runRiskCheck: vi.fn(async () => ({ level: "low" })),
  runExternalSteadfastCheck: vi.fn(async () => ({ ok: false })),
}));
vi.mock("@/lib/admin/risk-check", () => risk);

import { POST } from "./route";

const staff = (permissions: StaffContext["permissions"]) =>
  auth.getStaffContext.mockResolvedValue({ userId: "u", email: null, role: { key: "x", name: "X" }, permissions });
const ask = (body: unknown) =>
  POST(
    new Request("https://shop.test/admin/risk", {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
const looked = () =>
  [fraud.runFraudCheck, risk.runRiskCheck, risk.runExternalSteadfastCheck].map((f) => f.mock.calls.length);

beforeEach(() => vi.clearAllMocks());

describe("delivery-risk lookups", () => {
  it("answers only staff who may see risk details, before looking anything up", async () => {
    auth.getStaffContext.mockResolvedValue(null);
    expect((await ask({ check: "fraudchecker", phone: "01712345678" })).status).toBe(403);
    staff(["orders.read"]);
    expect((await ask({ check: "steadfast", phone: "01712345678" })).status).toBe(403);
    expect(looked()).toEqual([0, 0, 0]);
  });

  it("runs the one lookup that was asked for and is never stored by a browser", async () => {
    staff(["orders.write"]);
    const res = await ask({ check: "fraudchecker", phone: "01712345678" });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({ state: "error" });
    expect(fraud.runFraudCheck).toHaveBeenCalledWith("01712345678");
    await ask({ check: "own", phone: "01712345678" });
    expect(looked()).toEqual([1, 1, 0]);
  });

  it("refuses anything else", async () => {
    staff(["orders.write"]);
    for (const bad of ["{", {}, { check: "pathao", phone: "1" }, { check: "own", phone: "0".repeat(21) }])
      expect((await ask(bad)).status).toBe(400);
    expect(looked()).toEqual([0, 0, 0]);
  });
});
