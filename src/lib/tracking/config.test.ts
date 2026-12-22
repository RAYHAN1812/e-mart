import { describe, expect, it } from "vitest";
import { gtmIdSchema, resolveTrackingConfig } from "./config";

describe("gtmIdSchema", () => {
  it("accepts container ids and normalises case", () => {
    expect(gtmIdSchema.parse(" gtm-abc123 ")).toBe("GTM-ABC123");
  });
  it.each(["", "ABC123", "GTM-", "GTM-<script>", "GTM-AB CD", "G-ABC123", "GTM-ABC123456789012"])("rejects %j", (v) =>
    expect(gtmIdSchema.safeParse(v).success).toBe(false),
  );
});

describe("resolveTrackingConfig", () => {
  it("keeps using the deployment id until something is saved", () => {
    expect(resolveTrackingConfig({}, "GTM-ENV123")).toEqual({
      gtmId: "GTM-ENV123",
      ecommerce: true,
      source: "deployment",
    });
    expect(resolveTrackingConfig(null, undefined)).toMatchObject({ gtmId: "", source: "none" });
  });
  it("lets a saved setting win, including switching it off", () => {
    expect(resolveTrackingConfig({ gtmEnabled: true, gtmId: "gtm-new999", ecommerce: false }, "GTM-ENV123")).toEqual({
      gtmId: "GTM-NEW999",
      ecommerce: false,
      source: "admin",
    });
    expect(resolveTrackingConfig({ gtmEnabled: false, gtmId: "GTM-NEW999" }, "GTM-ENV123").gtmId).toBe("");
  });
  it("ignores a bad saved id and a bad deployment id", () => {
    expect(resolveTrackingConfig({ gtmEnabled: true, gtmId: "nope" }, "GTM-ENV123").gtmId).toBe("");
    expect(resolveTrackingConfig({}, "<script>").gtmId).toBe("");
  });
});
