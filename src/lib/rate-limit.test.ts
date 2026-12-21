import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
const env = vi.hoisted(() => ({ SUPABASE_SECRET_KEY: "service-key" as string | undefined }));
vi.mock("@/lib/env.server", () => ({ serverEnv: env }));
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ rpc }) }));

import { allow } from "./rate-limit";

beforeEach(() => {
  env.SUPABASE_SECRET_KEY = "service-key";
  rpc.mockReset();
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("allow()", () => {
  it("normal limits keep letting people through when the check fails", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await allow("login", "a", 5, 60)).toBe(true);
    rpc.mockRejectedValue(new Error("network"));
    expect(await allow("login", "a", 5, 60)).toBe(true);
  });

  it("fail-closed limits refuse when the check errors, throws, is unconfigured or gives no clear yes", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "down" } });
    expect(await allow("steadfast_fraud", "shop", 30, 3600, true)).toBe(false);
    rpc.mockRejectedValue(new Error("network"));
    expect(await allow("steadfast_fraud", "shop", 30, 3600, true)).toBe(false);
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await allow("steadfast_fraud", "shop", 30, 3600, true)).toBe(false);
    env.SUPABASE_SECRET_KEY = undefined;
    expect(await allow("steadfast_fraud", "shop", 30, 3600, true)).toBe(false);
  });

  it("fail-closed limits allow only an explicit yes and still stop at the limit", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    expect(await allow("steadfast_fraud", "shop", 30, 3600, true)).toBe(true);
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await allow("steadfast_fraud", "shop", 30, 3600, true)).toBe(false);
  });
});
