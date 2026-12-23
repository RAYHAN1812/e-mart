import type { DeliveryFees } from "@/lib/checkout/types";
import type { LandingConfig, LandingDelivery } from "./config";
import { campaignOpen } from "./layout";
import { MIN_PERCENT_OF_STORE_PRICE } from "./offer-guard";

type StoreVariant = {
  id: string;
  title: string;
  price: number;
  compare_at_price: number | null;
  available: number;
  options?: Record<string, string> | null;
  is_default?: boolean;
};

export type LandingVariant = {
  id: string;
  title: string;
  price: number;
  compare_at_price: number | null;
  available: number;
  sale_price?: number;
  /** Checkout charges no delivery from this many pieces; null when delivery is always charged. */
  free_from: number | null;
  is_default?: boolean;
};

/**
 * Prices the landing page shows, by the same rules checkout applies in the database: the page's own price counts only
 * while the campaign runs, when it is lower than the normal or flash-sale price, and not below the safety floor.
 */
export function landingVariants(
  variants: StoreVariant[],
  cfg: LandingConfig,
  nowMs: number,
  productName: string,
  flash: ReadonlyMap<string, number> = new Map(),
  /** Cost prices, server only. Checkout never sells below cost, so such an offer is not shown either. */
  costs: ReadonlyMap<string, number> = new Map(),
  /** The product's own "free delivery for N or more". */
  freeFrom: number | null = null,
): LandingVariant[] {
  const open = campaignOpen(cfg, nowMs);
  const offers = new Map(cfg.offers.items.filter((o) => open && o.enabled).map((o) => [o.variant_id, o]));
  return variants.map((v) => {
    const found = offers.get(v.id);
    const floor = Math.max(costs.get(v.id) ?? 0, Math.ceil((v.price * MIN_PERCENT_OF_STORE_PRICE) / 100));
    const offer = found && found.price >= floor ? found : undefined;
    const normal = flash.get(v.id) ?? v.price;
    return {
      id: v.id,
      title: v.title === "Default" ? productName : v.title,
      price: v.price,
      compare_at_price: offer?.original_price ?? v.compare_at_price,
      available: v.available,
      sale_price: offer && offer.price < normal ? offer.price : flash.get(v.id),
      is_default: v.is_default,
      free_from: v.options?._free_delivery === "1" ? 1 : freeFrom,
    };
  });
}

/** The charges beside the two delivery choices: the page's own where it has them. A closed area stays closed. */
export function landingFees(fees: DeliveryFees | undefined, d: LandingDelivery): DeliveryFees | undefined {
  if (!fees || !d.custom) return fees;
  return {
    ...fees,
    inside: fees.inside === null ? null : (d.inside ?? fees.inside),
    outside: fees.outside === null ? null : (d.outside ?? fees.outside),
  };
}

/** Delivery costs nothing on this page, wherever the parcel goes. */
export const alwaysFree = (d: LandingDelivery) => d.custom && d.inside === 0 && d.outside === 0;

export const headlineVariant = (list: LandingVariant[]) => list.find((v) => v.available > 0) ?? list[0];
