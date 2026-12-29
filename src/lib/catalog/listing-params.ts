/**
 * Everything a product list reads from the address (`parseFilters`). An address without any of these gets the page that
 * is saved whole; advertising parameters don't count. next.config.ts reads this file, so it imports nothing.
 */
export const listingParams = [
  "q",
  "brand",
  "min",
  "max",
  "stock",
  "sale",
  "rating",
  "discount",
  "c",
  "sort",
  "page",
] as const;
