import { describe, expect, it } from "vitest";
import { defaultBrand } from "@/config/brand";
import { isHiddenCategory } from "./hidden-categories";

describe("hidden categories", () => {
  it("hides nothing in a new store", () => {
    expect(isHiddenCategory(defaultBrand, "kitchen")).toBe(false);
  });
  it("hides exactly the slugs the store lists, ignoring letter case", () => {
    const brand = { hiddenCategories: ["baby-bibs", "File-Organizers"] };
    expect(isHiddenCategory(brand, "baby-bibs")).toBe(true);
    expect(isHiddenCategory(brand, "file-organizers")).toBe(true);
    expect(isHiddenCategory(brand, "kitchen")).toBe(false);
    expect(isHiddenCategory(brand, undefined)).toBe(false);
  });
});
