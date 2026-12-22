/**
 * Safety checks for a landing-page price, shared by the editor (to warn), the save action (to refuse) and mirrored in
 * the database at checkout. They catch typos such as 30 instead of 300 without blocking real promotions.
 * All amounts are integer paisa.
 */
export const MIN_PERCENT_OF_STORE_PRICE = 10;
export const CONFIRM_BELOW_PERCENT = 50;
export const MAX_ORIGINAL_TIMES_STORE_PRICE = 3;

export type OfferCheck = { level: "ok" | "ignored" | "confirm" | "block"; message: string };

export function landingPriceCheck(o: {
  price: number;
  originalPrice?: number | null;
  storePrice: number;
  costPrice?: number | null;
}): OfferCheck {
  const { price, storePrice } = o;
  if (price >= storePrice) {
    return { level: "ignored", message: "Not lower than the store price, so checkout will use the store price." };
  }
  const floor = Math.ceil((storePrice * MIN_PERCENT_OF_STORE_PRICE) / 100);
  if (price < floor) {
    return {
      level: "block",
      message: `Below ${MIN_PERCENT_OF_STORE_PRICE}% of the store price. This looks like a typing mistake.`,
    };
  }
  if (o.costPrice && o.costPrice > 0 && price < o.costPrice) {
    return { level: "block", message: "Below the product's cost price." };
  }
  if (o.originalPrice != null) {
    if (o.originalPrice <= price)
      return { level: "block", message: "The original price must be higher than the landing price." };
    if (o.originalPrice > storePrice * MAX_ORIGINAL_TIMES_STORE_PRICE) {
      return {
        level: "block",
        message: `The original price is more than ${MAX_ORIGINAL_TIMES_STORE_PRICE} times the store price.`,
      };
    }
  }
  if (price * 100 < storePrice * CONFIRM_BELOW_PERCENT) {
    return {
      level: "confirm",
      message: `More than ${100 - CONFIRM_BELOW_PERCENT}% off. Please confirm it is intended.`,
    };
  }
  return { level: "ok", message: "" };
}
