import { describe, expect, it } from "vitest";
import { landingProductSchema, packageSku } from "./product-input";

const pkg = (over: Record<string, unknown> = {}) => ({
  label: "1 Piece",
  price: 50000,
  active: true,
  is_default: true,
  ...over,
});
const input = (packages: unknown[], over: Record<string, unknown> = {}) => ({
  name: "Example Product",
  category_id: "11111111-1111-4111-8111-111111111111",
  status: "active",
  packages,
  ...over,
});
const error = (packages: unknown[]) => {
  const r = landingProductSchema.safeParse(input(packages));
  return r.success ? null : r.error.issues[0]?.message;
};

describe("landing product packages", () => {
  it("accepts a valid set with one available default", () => {
    const r = landingProductSchema.safeParse(
      input([pkg(), pkg({ label: "2 Pieces", price: 90000, compare_at: 100000, is_default: false })]),
    );
    expect(r.success).toBe(true);
  });

  it("requires at least one package and at least one available package", () => {
    expect(error([])).toMatch(/at least one package/i);
    expect(error([pkg({ active: false })])).toMatch(/at least one package must be available/i);
  });

  it("requires exactly one default, and the default must be available", () => {
    expect(error([pkg({ is_default: false }), pkg({ label: "2", is_default: false })])).toMatch(/exactly one/i);
    expect(error([pkg(), pkg({ label: "2" })])).toMatch(/exactly one/i);
    expect(error([pkg({ active: false }), pkg({ label: "2", is_default: false })])).toMatch(/must be available/i);
  });

  it("rejects duplicate labels, zero prices and a previous price that is not higher", () => {
    expect(error([pkg(), pkg({ is_default: false })])).toMatch(/different/i);
    expect(error([pkg({ price: 0 })])).toMatch(/price/i);
    expect(error([pkg({ compare_at: 50000 })])).toMatch(/higher/i);
  });

  it("builds SKUs from the position, never from the label", () => {
    expect(packageSku("abc123", 0)).toBe("LP-ABC123-1");
    expect(packageSku("abc123", 2)).toBe("LP-ABC123-3");
  });
});
