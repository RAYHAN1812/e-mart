import { describe, expect, it } from "vitest";
import { detectPricingMode, parseTakaToPaisa, productSchema } from "./product-validation";

const baseProduct = {
  name: "Organic Honey",
  slug: "organic-honey",
  category_id: "11111111-1111-4111-8111-111111111111",
  brand_id: null,
  short_description: "Pure honey",
  description: "100% pure",
  status: "active" as const,
  is_featured: false,
  package_select: false,
  warranty: "",
  delivery_note: "",
  extra_delivery_fee: 0,
  delivery_fee_inside: null,
  delivery_fee_outside: null,
  free_delivery_min_qty: null,
  seo_title: "",
  seo_description: "",
  images: [],
  specs: [],
  variants: [
    {
      sku: "HONEY-1",
      title: "Default",
      options: {},
      price: 50000,
      compare_at_price: 60000,
      cost_price: 30000,
      is_default: true,
      is_active: true,
      low_stock_threshold: 5,
      track_inventory: true,
    },
  ],
};

describe("parseTakaToPaisa", () => {
  it("parses empty, integer, and decimal values accurately", () => {
    expect(parseTakaToPaisa("")).toBeNull();
    expect(parseTakaToPaisa("  ")).toBeNull();
    expect(parseTakaToPaisa("500")).toBe(50000);
    expect(parseTakaToPaisa("199.50")).toBe(19950);
    expect(parseTakaToPaisa("0")).toBe(0);
  });

  it("returns NaN for malformed strings", () => {
    expect(Number.isNaN(parseTakaToPaisa("abc"))).toBe(true);
    expect(Number.isNaN(parseTakaToPaisa("12.345"))).toBe(true);
    expect(Number.isNaN(parseTakaToPaisa("100tk"))).toBe(true);
  });
});

describe("detectPricingMode", () => {
  it("detects single, package, and quantity modes", () => {
    expect(detectPricingMode(false, [{ options: {} }])).toBe("single");
    expect(detectPricingMode(true, [{ options: { _note: "Combo" } }])).toBe("package");
    expect(detectPricingMode(true, [{ options: { _pricing_mode: "quantity", _qty: "2" } }])).toBe("quantity");
    expect(detectPricingMode(true, [{ options: { _qty: "1" } }, { options: { _qty: "2" } }])).toBe("quantity");
  });
});

describe("productSchema validation", () => {
  it("accepts a valid single-price product", () => {
    expect(productSchema.safeParse(baseProduct).success).toBe(true);
  });

  it("rejects zero/negative prices and invalid compare-at prices", () => {
    expect(
      productSchema.safeParse({
        ...baseProduct,
        variants: [{ ...baseProduct.variants[0], price: 0 }],
      }).success,
    ).toBe(false);

    expect(
      productSchema.safeParse({
        ...baseProduct,
        variants: [{ ...baseProduct.variants[0], price: 50000, compare_at_price: 50000 }],
      }).success,
    ).toBe(false);
  });

  it("rejects duplicate SKUs", () => {
    expect(
      productSchema.safeParse({
        ...baseProduct,
        variants: [baseProduct.variants[0], { ...baseProduct.variants[0], sku: "honey-1", is_default: false }],
      }).success,
    ).toBe(false);
  });

  it("requires package title and prevents duplicate quantities in quantity-based pricing", () => {
    const missingTitle = productSchema.safeParse({
      ...baseProduct,
      package_select: true,
      variants: [{ ...baseProduct.variants[0], title: "   " }],
    });
    expect(missingTitle.success).toBe(false);

    const dupQty = productSchema.safeParse({
      ...baseProduct,
      package_select: true,
      variants: [
        { ...baseProduct.variants[0], sku: "H-1", title: "1 pc", options: { _pricing_mode: "quantity", _qty: "2" } },
        {
          ...baseProduct.variants[0],
          sku: "H-2",
          title: "2 pcs",
          is_default: false,
          options: { _pricing_mode: "quantity", _qty: "2" },
        },
      ],
    });
    expect(dupQty.success).toBe(false);

    const validQty = productSchema.safeParse({
      ...baseProduct,
      package_select: true,
      variants: [
        { ...baseProduct.variants[0], sku: "H-1", title: "1 পিস", options: { _pricing_mode: "quantity", _qty: "1" } },
        {
          ...baseProduct.variants[0],
          sku: "H-2",
          title: "2 পিস",
          price: 90000,
          compare_at_price: 100000,
          is_default: false,
          options: { _pricing_mode: "quantity", _qty: "2", _free_delivery: "1" },
        },
      ],
    });
    expect(validQty.success).toBe(true);
  });

  it("rejects out-of-range delivery charges and free_delivery_min_qty", () => {
    expect(productSchema.safeParse({ ...baseProduct, delivery_fee_inside: -100 }).success).toBe(false);
    expect(productSchema.safeParse({ ...baseProduct, free_delivery_min_qty: 1 }).success).toBe(false);
    expect(productSchema.safeParse({ ...baseProduct, free_delivery_min_qty: 100 }).success).toBe(false);
  });

  describe("optional status and estimated delivery lines", () => {
    it("accepts a product with both lines missing, blank or filled", () => {
      expect(productSchema.safeParse(baseProduct).success).toBe(true);
      expect(productSchema.safeParse({ ...baseProduct, status_line: "", estimated_delivery_line: "" }).success).toBe(
        true,
      );
      expect(productSchema.safeParse({ ...baseProduct, status_line: "   ", estimated_delivery_line: "" }).success).toBe(
        true,
      );
      const filled = productSchema.safeParse({
        ...baseProduct,
        status_line: "স্টকে আছে",
        estimated_delivery_line: "৩–৫ দিন",
      });
      expect(filled.success && filled.data.status_line).toBe("স্টকে আছে");
    });
    it("accepts either line alone and rejects only an over-long one", () => {
      expect(productSchema.safeParse({ ...baseProduct, status_line: "x" }).success).toBe(true);
      expect(productSchema.safeParse({ ...baseProduct, estimated_delivery_line: "x" }).success).toBe(true);
      expect(productSchema.safeParse({ ...baseProduct, status_line: "x".repeat(201) }).success).toBe(false);
    });
  });
});
