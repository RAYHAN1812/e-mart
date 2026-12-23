import { z } from "zod";
import { isKnownDistrict } from "@/lib/bd-locations";

export { quoteErrorText } from "./messages";

/** Shared by the browser form and the server. The server always re-validates. */
export const bdPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
  .pipe(z.string().regex(/^01[3-9]\d{8}$/, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"));

const cartItem = z.object({
  variant_id: z.string().uuid(),
  quantity: z.number().int().min(1).max(99),
  /** Slug of the landing page the shopper ordered from. The database applies that page's own price only if it is valid. */
  landing: z
    .string()
    .max(80)
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    .optional(),
  /** Id of the pack chosen on that page. The database reads its price and quantity from the published page. */
  pack: z.string().min(1).max(60).optional(),
});

export const cartItems = z.array(cartItem).min(1, "কার্ট খালি").max(50);

export const paymentMethods = ["cod", "bkash", "nagad", "rocket", "sslcommerz"] as const;

export const checkoutSchema = z.object({
  checkoutKey: z.string().uuid(),
  draftKey: z.string().uuid().optional(),
  name: z.string().trim().min(2, "আপনার নাম লিখুন").max(120),
  phone: bdPhone,
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.string().email("সঠিক ইমেইল ঠিকানা দিন").optional()),
  division: z.string().trim().min(1, "বিভাগ নির্বাচন করুন").max(60),
  district: z
    .string()
    .trim()
    .refine((d) => d === "Outside Dhaka" || isKnownDistrict(d), "ডেলিভারি এলাকা নির্বাচন করুন"),
  area: z.string().trim().min(2, "এলাকা বা উপজেলা লিখুন").max(120),
  address: z.string().trim().min(5, "আপনার সম্পূর্ণ ঠিকানা লিখুন").max(300),
  note: z.string().trim().max(1000).optional(),
  coupon: z.string().trim().max(32).optional(),
  payment: z.enum(paymentMethods),
  items: cartItems,
  expectedTotal: z.number().int().min(0),
  source: z.string().max(120).optional(),
  attribution: z.record(z.string(), z.string().max(300)).optional(),
  /** Filled only by simple bots (see the invisible field in the checkout form). */
  trap: z.string().max(200).optional(),
});
export type CheckoutInput = z.input<typeof checkoutSchema>;

export const draftSchema = z.object({
  draftKey: z.string().uuid(),
  /** When the browser sent this, in milliseconds: puts saves that arrive together in the right order. */
  at: z.number().int().positive().optional().catch(undefined),
  source: z.string().max(120).optional(),
  name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(20).optional(),
  email: z.string().trim().max(200).optional(),
  division: z.string().trim().max(60).optional(),
  district: z.string().trim().max(60).optional(),
  area: z.string().trim().max(120).optional(),
  address: z.string().trim().max(300).optional(),
  note: z.string().trim().max(1000).optional(),
  items: z.array(cartItem).max(50),
  attribution: z.record(z.string(), z.string().max(300)).optional(),
});
export type DraftInput = z.input<typeof draftSchema>;

export const couponErrorText: Record<string, string> = {
  not_found: "এই কুপন কোডটি পাওয়া যায়নি।",
  not_started: "এই কুপনটি এখনো চালু হয়নি।",
  expired: "এই কুপনের মেয়াদ শেষ হয়ে গেছে।",
  usage_limit_reached: "এই কুপনটি আর ব্যবহার করা যাবে না।",
  below_minimum: "এই কুপনের জন্য অর্ডারের পরিমাণ কম।",
  not_applicable: "এই কুপনটি আপনার কার্টের পণ্যের জন্য প্রযোজ্য নয়।",
  already_used: "আপনি এই কুপনটি আগেই ব্যবহার করেছেন।",
  first_order_only: "এই কুপনটি শুধু প্রথম অর্ডারের জন্য।",
};
