import { describe, expect, it } from "vitest";
import { landingPriceCheck } from "./offer-guard";

const check = (price: number, extra: Partial<Parameters<typeof landingPriceCheck>[0]> = {}) =>
  landingPriceCheck({ price, storePrice: 45000, ...extra }).level;

describe("landing price guard", () => {
  it("accepts an ordinary promotion", () => {
    expect(check(30000)).toBe("ok");
    expect(check(22500)).toBe("ok");
  });
  it("asks for confirmation on a deep discount, without blocking it", () => {
    expect(check(22499)).toBe("confirm");
    expect(check(5000)).toBe("confirm");
  });
  it("blocks typos below 10% of the store price", () => {
    expect(check(4499)).toBe("block");
    expect(check(100)).toBe("block");
    expect(check(4500)).toBe("confirm");
  });
  it("blocks prices below cost", () => {
    expect(check(30000, { costPrice: 31000 })).toBe("block");
    expect(check(30000, { costPrice: 30000 })).toBe("ok");
    expect(check(30000, { costPrice: null })).toBe("ok");
  });
  it("ignores a price that is not lower", () => {
    expect(check(45000)).toBe("ignored");
    expect(check(60000)).toBe("ignored");
  });
  it("checks the original price shown", () => {
    expect(check(30000, { originalPrice: 50000 })).toBe("ok");
    expect(check(30000, { originalPrice: 30000 })).toBe("block");
    expect(check(30000, { originalPrice: 135001 })).toBe("block");
    expect(check(30000, { originalPrice: 135000 })).toBe("ok");
  });
});
