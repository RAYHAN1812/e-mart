import type { ProductSort } from "./types";

/** Zod-free: listing controls run in the browser and must not pull in the validation library. */
export const sortOptions: { value: ProductSort; label: string }[] = [
  { value: "relevance", label: "Recommended" },
  { value: "newest", label: "Newest" },
  { value: "best", label: "Best selling" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
  { value: "discount", label: "Biggest discount" },
];

export const discountOptions = [10, 20, 30, 50];
