import { describe, expect, it } from "vitest";
import { DEFAULT_DELIVERY, landingConfigSchema, normalizeLandingConfig } from "./config";
import { alwaysFree, landingFees } from "./prices";

const shop = { inside: 7000, outside: 13000, insideName: "in", outsideName: "out" };
const own = { ...DEFAULT_DELIVERY, custom: true };

describe("delivery of a landing page", () => {
  it("uses the page's charge, 0 included, and the shop's where the page has none", () => {
    expect(landingFees(shop, { ...own, inside: 0 })).toEqual({ ...shop, inside: 0 });
    expect(landingFees(shop, { ...own, custom: false, inside: 0 })).toBe(shop);
  });

  it("never opens an area the shop has closed", () => {
    expect(landingFees({ ...shop, inside: null }, { ...own, inside: 0 })?.inside).toBeNull();
  });

  it("is free everywhere only when both charges are zero and in use", () => {
    expect(alwaysFree({ ...own, inside: 0, outside: 0 })).toBe(true);
    expect(alwaysFree({ ...own, inside: 0 })).toBe(false);
    expect(alwaysFree({ ...own, custom: false, inside: 0, outside: 0 })).toBe(false);
  });

  it("older pages keep the shop's charges, an emptied text stays empty, and wrong amounts are refused", () => {
    expect(normalizeLandingConfig({}).delivery).toEqual(DEFAULT_DELIVERY);
    expect(normalizeLandingConfig({ delivery: { custom: true, inside: 0, free_text: "" } }).delivery).toEqual({
      ...own,
      inside: 0,
      free_text: "",
    });
    for (const inside of [-1, 1.5, 1_000_001])
      expect(landingConfigSchema.safeParse({ delivery: { ...own, inside } }).success).toBe(false);
  });
});
