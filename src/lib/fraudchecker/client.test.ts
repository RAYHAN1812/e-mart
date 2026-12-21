import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { FraudCheckerError, lookupFraudChecker } from "./client";

const KEY = "test-key-123 &=?";
const good = { success: true, total_parcels: 3, total_delivered: 3, risk_status: "x" };
const respond = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), { status });

beforeEach(() => vi.stubEnv("FRAUDCHECKER_API_KEY", KEY));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("lookupFraudChecker", () => {
  it("calls the documented endpoint with the key and phone safely encoded", async () => {
    const f = vi.fn(async () => respond(good));
    vi.stubGlobal("fetch", f);
    const r = await lookupFraudChecker("01712345678");
    expect(r.totalParcels).toBe(3);
    const url = new URL(String((f.mock.calls[0] as unknown[])[0]));
    expect(url.origin + url.pathname).toBe("https://fraudchecker.link/api/v1/qc/");
    expect(url.searchParams.get("api_key")).toBe(KEY);
    expect(url.searchParams.get("phone")).toBe("01712345678");
    expect(String(url)).not.toContain(KEY);
  });
  it("refuses an invalid phone or a missing key without any request", async () => {
    const f = vi.fn();
    vi.stubGlobal("fetch", f);
    await expect(lookupFraudChecker("123")).rejects.toThrow(/valid Bangladeshi/);
    vi.stubEnv("FRAUDCHECKER_API_KEY", "");
    await expect(lookupFraudChecker("01712345678")).rejects.toThrow(/not set up/);
    expect(f).not.toHaveBeenCalled();
  });
  it.each([
    [401, /didn't accept/],
    [403, /didn't accept/],
    [429, /limit is reached/],
    [500, /HTTP 500/],
  ])("turns HTTP %i into a plain message that never contains the key", async (status, re) => {
    vi.stubGlobal("fetch", async () => respond({ error: `bad key ${KEY}` }, status));
    const e = await lookupFraudChecker("01712345678").catch((x) => x);
    expect(e).toBeInstanceOf(FraudCheckerError);
    expect(e.message).toMatch(re);
    expect(e.message).not.toContain(KEY);
  });
  it("handles timeouts, network failures and unreadable or unrecognised answers", async () => {
    const t = Object.assign(new Error("t"), { name: "TimeoutError" });
    vi.stubGlobal("fetch", async () => {
      throw t;
    });
    await expect(lookupFraudChecker("01712345678")).rejects.toThrow(/too long/);
    vi.stubGlobal("fetch", async () => {
      throw new Error(`connect failed https://fraudchecker.link/api/v1/qc/?api_key=${KEY}`);
    });
    const e = await lookupFraudChecker("01712345678").catch((x) => x);
    expect(e.message).toMatch(/couldn't be reached/);
    expect(e.message).not.toContain(KEY);
    vi.stubGlobal("fetch", async () => respond("<html>nope</html>"));
    await expect(lookupFraudChecker("01712345678")).rejects.toThrow(/doesn't understand/);
    vi.stubGlobal("fetch", async () => respond({ success: false }));
    await expect(lookupFraudChecker("01712345678")).rejects.toThrow(/doesn't understand/);
  });

  it("logs only key names and types for an unrecognised answer, never values, the key or the URL", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ status: "ok", data: { phone: "01712345678", n: 3 } }))),
    );
    await expect(lookupFraudChecker("01712345678")).rejects.toThrow(/doesn't understand/);
    const line = spy.mock.calls.map((c) => c.join(" ")).join("\n");
    expect(line).toContain("{status:string,data:{phone:string,n:number}}");
    expect(line).not.toContain("01712345678");
    expect(line).not.toContain("api_key");
    expect(line).not.toContain("fraudchecker.link");
  });

  it("does not log a key name that is itself a phone number", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ "01712345678": { total: 1 } }))),
    );
    await expect(lookupFraudChecker("01712345678")).rejects.toThrow();
    expect(spy.mock.calls.map((c) => c.join(" ")).join("\n")).not.toContain("0171234");
  });
});
