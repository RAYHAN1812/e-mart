import { describe, expect, it } from "vitest";
import { discountPercent, formatBDT, toPaisa } from "./money";

describe("money", () => {
  it("converts taka to integer paisa without float drift", () => {
    expect(toPaisa(19.99)).toBe(1999);
    expect(toPaisa(0.1 + 0.2)).toBe(30);
  });
  it("formats with South Asian grouping", () => {
    expect(formatBDT(toPaisa(125000))).toBe("৳1,25,000");
    expect(formatBDT(toPaisa(99.5))).toBe("৳99.5");
    expect(formatBDT(-toPaisa(50))).toBe("-৳50");
  });
  it("rejects non-integer paisa", () => {
    expect(() => formatBDT(10.5)).toThrow();
  });
  it("computes discount percentages", () => {
    expect(discountPercent(toPaisa(4200), toPaisa(3450))).toBe(18);
    expect(discountPercent(toPaisa(100), toPaisa(100))).toBe(0);
    expect(discountPercent(0, 0)).toBe(0);
  });
});
