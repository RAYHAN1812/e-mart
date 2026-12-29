import { describe, expect, it } from "vitest";
import { productsComeFirst } from "./home-order";

const layout = (...kinds: string[]) => kinds.map((kind) => ({ kind }));

describe("productsComeFirst", () => {
  it("is true when the slider above has no pictures, or stands below the products", () => {
    expect(productsComeFirst(layout("hero", "all_products", "social"), false)).toBe(true);
    expect(productsComeFirst(layout("all_products", "hero"), true)).toBe(true);
  });
  it("is false with a banner or another section above, and without the products", () => {
    expect(productsComeFirst(layout("hero", "all_products"), true)).toBe(false);
    expect(productsComeFirst(layout("banner", "all_products"), false)).toBe(false);
    expect(productsComeFirst(layout("hero", "categories", "all_products"), false)).toBe(false);
    expect(productsComeFirst(layout("hero"), false)).toBe(false);
  });
});
