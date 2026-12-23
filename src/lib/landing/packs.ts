import { formatBDT } from "@/lib/money";
import type { LandingConfig, PricingTier } from "./config";
import { MIN_PERCENT_OF_STORE_PRICE } from "./offer-guard";
import type { LandingVariant } from "./prices";

type Option = { id: string; is_default?: boolean };

/** The product option a pack sends: the one staff chose, or the product's default. The database applies the same rule. */
export function packVariant<T extends Option>(pack: Pick<PricingTier, "variant_id">, variants: T[]): T | undefined {
  if (pack.variant_id) return variants.find((v) => v.id === pack.variant_id);
  return variants.find((v) => v.is_default) ?? variants[0];
}

/** The packs a shopper sees: only finished ones that are switched on. */
export const shownPacks = (pricing: LandingConfig["pricing"]) =>
  pricing.mode === "pax" ? pricing.tiers.filter((t) => t.enabled !== false && t.quantity) : [];

/** Price of the pre-selected pack for the price at the top of the page. null when no pack has its own price. */
export function headlinePackPrice(pricing: LandingConfig["pricing"], variants: LandingVariant[]): number | null {
  const usable = shownPacks(pricing).filter((t) => (packVariant(t, variants)?.available ?? 0) >= t.quantity!);
  return (usable.find((t) => t.is_default) ?? usable[0])?.price ?? null;
}

/**
 * Older pages took the pack price from the product. The editor shows that price in the box, so staff see what is
 * charged today and it stays theirs from the next save on.
 */
export function fillPackPrices(tiers: PricingTier[], variants: LandingVariant[]): PricingTier[] {
  return tiers.map((t) => {
    const v = packVariant(t, variants);
    if (t.price || !t.quantity || !v) return t;
    const unit = v.sale_price ?? v.price;
    const compare = v.compare_at_price && v.compare_at_price > unit ? v.compare_at_price * t.quantity : null;
    return { ...t, price: unit * t.quantity, original_price: t.original_price ?? compare };
  });
}

type StoreOption = Option & { title: string; price: number; cost_price?: number | null };

/** What is wrong with the packs, or null. Hidden packs may be unfinished. */
export function packProblem(pricing: LandingConfig["pricing"], variants: StoreOption[]): string | null {
  if (pricing.mode !== "pax") return null;
  for (const [i, t] of pricing.tiers.entries()) {
    if (t.enabled === false) continue;
    const name = `Pack ${i + 1}${t.label ? ` (${t.label})` : ""}`;
    if (!t.label.trim()) return `${name}: write a title, or hide the pack.`;
    if (!t.quantity) return `${name}: write the quantity.`;
    if (!t.price) return `${name}: write the selling price.`;
    if (t.original_price && t.original_price <= t.price)
      return `${name}: the original price must be higher than the selling price.`;
    const v = packVariant(t, variants);
    if (!v) return `${name}: the chosen product option no longer exists. Choose another one.`;
    if (t.price < Math.ceil((v.price * t.quantity * MIN_PERCENT_OF_STORE_PRICE) / 100))
      return `${name}: ${formatBDT(t.price)} is below ${MIN_PERCENT_OF_STORE_PRICE}% of the shop price for ${t.quantity}. This looks like a typing mistake.`;
    if (v.cost_price && t.price < v.cost_price * t.quantity)
      return `${name}: the selling price is below what the product costs you.`;
  }
  return null;
}
