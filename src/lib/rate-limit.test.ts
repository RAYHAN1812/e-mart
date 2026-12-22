import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const seen = vi.hoisted(() => ({ ip: "" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(seen.ip ? { "x-forwarded-for": seen.ip } : {}) }));
const env = vi.hoisted(() => ({ SUPABASE_SECRET_KEY: "service-key" as string | undefined }));
vi.mock("@/lib/env.server", () => ({ serverEnv: env }));
const rpc = vi.hoisted(() => vi.fn());
vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: () => ({ rpc }) }));

import { LIMITS } from "./limits";
import { allow, clientIp, flooded, networkOf } from "./rate-limit";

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

describe("one network", () => {
  it("counts every address of one IPv6 connection together, and leaves IPv4 as it is", () => {
    expect(networkOf("2405:8100:8000:5ca1::18:6a2e")).toBe("2405:8100:8000:5ca1::/64");
    expect(networkOf("2405:8100:8000:5ca1:1:2:3:4")).toBe("2405:8100:8000:5ca1::/64");
    expect(networkOf("2001:db8::1")).toBe("2001:db8:0:0::/64");
    expect(networkOf("103.4.146.10")).toBe("103.4.146.10");
    expect(networkOf("::ffff:103.4.146.10")).toBe("::ffff:103.4.146.10");
  });

  it("has no shared limit when the address isn't known", async () => {
    seen.ip = "127.0.0.1";
    expect(await clientIp()).toBe("");
    for (let i = 0; i < 500; i++) expect(await flooded()).toBeNull();
  });

  it("is told to wait only after a flood of product requests", async () => {
    seen.ip = "103.4.146.10";
    for (let i = 0; i < LIMITS["api-ip"].max; i++) expect(await flooded()).toBeNull();
    const answer = await flooded();
    expect(answer?.status).toBe(429);
    expect(answer?.headers.get("retry-after")).toBe("10");
    seen.ip = "103.4.146.11";
    expect(await flooded()).toBeNull();
  });
});
