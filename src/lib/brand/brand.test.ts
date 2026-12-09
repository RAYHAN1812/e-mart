import { describe, expect, it } from "vitest";
import { brandSchema, defaultBrand } from "@/config/brand";
import { mergeBrand } from "./get-brand";
import { brandCssVariables, contrastRatio } from "./theme";

describe("brand settings", () => {
  it("default brand passes its own schema", () => {
    expect(brandSchema.safeParse(defaultBrand).success).toBe(true);
  });
  it("merges stored overrides over defaults", () => {
    const b = mergeBrand({ name: "Other", colors: { ...defaultBrand.colors, primary: "#123456" } });
    expect(b.name).toBe("Other");
    expect(b.colors.primary).toBe("#123456");
    expect(b.colors.accent).toBe(defaultBrand.colors.accent);
  });
  it("falls back to defaults when stored values are invalid", () => {
    const b = mergeBrand({ colors: { ...defaultBrand.colors, primary: "green" } });
    expect(b).toEqual(defaultBrand);
  });
  it("exposes colours as CSS variables", () => {
    expect(brandCssVariables(defaultBrand)["--brand-primary"]).toBe("#006B43");
  });
  it("default text and button colours meet WCAG AA contrast", () => {
    const c = defaultBrand.colors;
    expect(contrastRatio(c.primaryForeground, c.primary)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.ink, c.surface)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(c.accentForeground, c.accent)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio("#FFFFFF", c.sale)).toBeGreaterThanOrEqual(4.5);
  });
});
