import { z } from "zod";
import { isKnownDistrict } from "@/lib/bd-locations";

/** Shared by the browser form and the server. The server always re-validates. */
export const bdPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
  .pipe(z.string().regex(/^01[3-9]\d{8}$/, "Enter a valid mobile number (01XXXXXXXXX)"));

export const cartItems = z
  .array(z.object({ variant_id: z.string().uuid(), quantity: z.number().int().min(1).max(99) }))
  .min(1, "Cart is empty")
  .max(50);

export const paymentMethods = ["cod", "bkash", "nagad", "rocket", "sslcommerz"] as const;

export const checkoutSchema = z.object({
  checkoutKey: z.string().uuid(),
  draftKey: z.string().uuid().optional(),
  name: z.string().trim().min(2, "Enter a name").max(120),
  phone: bdPhone,
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.string().email("Enter a valid email").optional()),
  division: z.string().trim().min(1, "Choose a division").max(60),
  district: z.string().trim().refine(isKnownDistrict, "Choose a district"),
  area: z.string().trim().min(2, "Enter area/upazila").max(120),
  address: z.string().trim().min(5, "Enter your full address").max(300),
  note: z.string().trim().max(1000).optional(),
  coupon: z.string().trim().max(32).optional(),
  payment: z.enum(paymentMethods),
  items: cartItems,
  expectedTotal: z.number().int().min(0),
  source: z.string().max(120).optional(),
  attribution: z.record(z.string(), z.string().max(300)).optional(),
});
export type CheckoutInput = z.input<typeof checkoutSchema>;

export const draftSchema = z.object({
  draftKey: z.string().uuid(),
  source: z.string().max(120).optional(),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().max(200).optional(),
  division: z.string().trim().max(60).optional(),
  district: z.string().trim().max(60).optional(),
  area: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  note: z.string().trim().max(1000).optional(),
  items: z.array(z.object({ variant_id: z.string().uuid(), quantity: z.number().int().min(1).max(99) })).max(50),
  attribution: z.record(z.string(), z.string().max(300)).optional(),
});
export type DraftInput = z.input<typeof draftSchema>;

/** Bangla messages for errors returned by compute_quote and place_order. */
export const quoteErrorText: Record<string, string> = {
  empty_cart: "Your cart is empty.",
  too_many_items: "You can order at most 50 different products at once.",
  invalid_quantity: "Invalid product quantity.",
  unavailable: "A product is no longer available. Remove it from the cart.",
  insufficient_stock: "A product doesn't have enough stock. Reduce the quantity.",
  no_delivery_zone: "Choose a district to see the delivery charge.",
  invalid_coupon: "The coupon is not valid.",
  price_changed: "Prices have changed. Check the new total and order again.",
  invalid_phone: "Enter a valid mobile number.",
  invalid_name: "Enter your name.",
  invalid_address: "Enter your full address.",
  cod_limit: "Cash on delivery isn't available for an order this large.",
  method_unavailable: "This payment method isn't available right now.",
};

export const couponErrorText: Record<string, string> = {
  not_found: "This coupon code was not found.",
  not_started: "This coupon isn't active yet.",
  expired: "This coupon has expired.",
  usage_limit_reached: "This coupon can't be used any more.",
  below_minimum: "The order is too small for this coupon.",
  not_applicable: "This coupon doesn't apply to the products in your cart.",
  already_used: "You've already used this coupon.",
  first_order_only: "This coupon is for first orders only.",
};
