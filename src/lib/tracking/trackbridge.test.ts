import { describe, expect, it } from "vitest";
import nextConfig from "../../../next.config";
import { TRACKBRIDGE_ORIGIN, trackbridgeSiteId } from "./trackbridge";

describe("trackbridgeSiteId", () => {
  it("is set by itself only on the live shop", () => {
    expect(trackbridgeSiteId("https://sadidmartbd.com", undefined)).toBe("sadidmartbd-e6ab20");
    expect(trackbridgeSiteId("https://www.sadidmartbd.com/", "")).toBe("sadidmartbd-e6ab20");
    expect(trackbridgeSiteId("http://localhost:3000", undefined)).toBe("");
    expect(trackbridgeSiteId("https://sadidmartbd.com.example.com", undefined)).toBe("");
    expect(trackbridgeSiteId(undefined, undefined)).toBe("");
  });

  it("follows the setting, and takes nothing that isn't an id", () => {
    expect(trackbridgeSiteId("http://localhost:3000", "test-1")).toBe("test-1");
    expect(trackbridgeSiteId("https://sadidmartbd.com", "off")).toBe("");
    expect(trackbridgeSiteId("https://sadidmartbd.com", "a-1/../x")).toBe("");
  });

  it("may be loaded and reached under the shop's script rules", async () => {
    const csp = (await nextConfig.headers!())[0].headers.find((h) => h.key === "Content-Security-Policy")!.value;
    for (const rule of ["script-src", "connect-src"])
      expect(csp.split("; ").find((r) => r.startsWith(rule))).toContain(` ${TRACKBRIDGE_ORIGIN}`);
  });
});
