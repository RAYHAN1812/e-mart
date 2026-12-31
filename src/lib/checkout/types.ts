import type { TrackedCustomer, TrackedItem } from "@/lib/tracking/data-layer";

/** The two choices of the order form. A charge of `null` means the shop doesn't deliver there now. */
export type DeliveryFees = {
  inside: number | null;
  outside: number | null;
  insideName: string;
  outsideName: string;
};

/** What a landing page says about delivery. An empty text shows nothing; no `freeText` keeps the shop's word. */
export type LandingDeliveryTexts = { freeText?: string; note?: string };

export type QuoteLine = {
  variant_id: string;
  product_id: string;
  /** Short numeric tracking id (101-999) used in analytics events. */
  tracking_id?: string;
  /** Category and brand name, for analytics events only. */
  category?: string;
  brand?: string;
  name: string;
  variant_title: string;
  sku: string;
  image_path: string | null;
  unit_price: number;
  regular_price: number;
  quantity: number;
  line_total: number;
};

export type Quote = {
  lines: QuoteLine[];
  subtotal: number;
  discount: number;
  delivery_fee: number;
  /** True when a product's "free delivery for N or more" offer made delivery free. */
  free_delivery_offer?: boolean;
  tax: number;
  tax_included: boolean;
  total: number;
  zone: {
    id: string;
    code: string;
    name: string;
    min_days: number;
    max_days: number;
    free_shipping_threshold: number | null;
  } | null;
  coupon: { id: string; code: string } | null;
  coupon_error: string | null;
  errors: { code: string; variant_id?: string; available?: number }[];
};

/** What a customer sees once their order is saved. */
export type Receipt = {
  /** The order number as customers know it. */
  number: string;
  heading: string;
  message: string;
  status: string;
  lines: { name: string; variant: string; quantity: number; total: number }[];
  subtotal: number;
  discount: number;
  delivery: number;
  total: number;
  /** The purchase event for ads and analytics; null when this order must not be counted. */
  purchase: {
    transactionId: string;
    /** The products only, without the delivery charge. */
    value: number;
    shipping: number;
    coupon?: string;
    items: TrackedItem[];
    customer: TrackedCustomer | null;
  } | null;
};

/** The line under the order button, with {terms}, {returns} and {privacy} for the links, and its saved style. */
export type TermsText = { text: string; css: string };
