import { describe, expect, it } from "vitest";
import { landingConfigSchema, type PricingTier } from "./config";
import { fillPackPrices, headlinePackPrice, packProblem, packVariant, shownPacks } from "./packs";

const ids = ["11111111-1111-4111-8111-111111111111", "22222222-2222-4222-8222-222222222222"] as const;
const options = [
  { id: ids[0], title: "One", price: 50_000, cost_price: 20_000 },
  { id: ids[1], title: "Two", price: 90_000, cost_price: null, is_default: true },
];
const pack = (more: Partial<PricingTier> = {}): PricingTier => ({
  id: "p",
  label: "Family",
  subtitle: "",
  badge: "",
  variant_id: "",
  quantity: 2,
  price: 100_000,
  original_price: null,
  free_delivery_badge: false,
  free_delivery: false,
  is_default: false,
  enabled: true,
  ...more,
});
const pricing = (...tiers: PricingTier[]) => ({ mode: "pax" as const, section_title: "", tiers });

describe("landing page packs", () => {
  it("are never made by themselves: a page starts without any, and stays so", () => {
    expect(landingConfigSchema.parse({ pricing: { mode: "pax" } }).pricing.tiers).toEqual([]);
  });

  it("keep an unfinished pack in a draft, but it can't be shown or saved as finished", () => {
    const draft = landingConfigSchema.parse({ pricing: { mode: "pax", tiers: [{ id: "a", quantity: null }] } }).pricing;
    expect(draft.tiers[0]).toMatchObject({ label: "", quantity: null, price: null, badge: "", subtitle: "" });
    expect(shownPacks(draft)).toEqual([]);
    expect(packProblem(draft, options)).toMatch(/title/);
    expect(packProblem(pricing(pack({ quantity: null })), options)).toMatch(/quantity/);
    expect(packProblem(pricing(pack({ price: null })), options)).toMatch(/selling price/);
    expect(packProblem(pricing(pack({ price: null, enabled: false })), options)).toBeNull();
  });

  it("refuse prices that must be a mistake and accept any other, also above the shop price", () => {
    expect(packProblem(pricing(pack()), options)).toBeNull();
    expect(packProblem(pricing(pack({ price: 500_000 })), options)).toBeNull();
    expect(packProblem(pricing(pack({ price: 1_000 })), options)).toMatch(/typing mistake/);
    expect(packProblem(pricing(pack({ variant_id: ids[0], price: 39_000 })), options)).toMatch(/costs you/);
    expect(packProblem(pricing(pack({ original_price: 100_000 })), options)).toMatch(/higher/);
  });

  it("send the default option unless staff chose one", () => {
    expect(packVariant(pack(), options)?.id).toBe(ids[1]);
    expect(packVariant(pack({ variant_id: ids[0] }), options)?.id).toBe(ids[0]);
    expect(packVariant(pack({ variant_id: "gone" }), options)).toBeUndefined();
  });

  it("show the price an older pack is sold at today, and leave written prices alone", () => {
    const now = [
      { id: ids[0], title: "One", price: 50_000, compare_at_price: 60_000, available: 9, free_from: null },
      { id: ids[1], title: "Two", price: 90_000, compare_at_price: null, available: 0, free_from: null },
    ];
    const old = pack({ variant_id: ids[0], price: null });
    expect(fillPackPrices([old, pack()], now)).toMatchObject([
      { price: 100_000, original_price: 120_000 },
      { price: 100_000, original_price: null },
    ]);
    expect(headlinePackPrice(pricing(pack({ variant_id: ids[1], price: 1 }), pack()), now)).toBe(100_000);
    expect(headlinePackPrice(pricing(old), now)).toBeNull();
  });
});
