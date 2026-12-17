import { z } from "zod";
import { isKnownDistrict } from "@/lib/bd-locations";

/** Shared by the browser form and the server. The server always re-validates. */
export const bdPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
  .pipe(z.string().regex(/^01[3-9]\d{8}$/, "সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)"));

export const cartItems = z
  .array(z.object({ variant_id: z.string().uuid(), quantity: z.number().int().min(1).max(99) }))
  .min(1, "কার্ট খালি")
  .max(50);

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
  empty_cart: "আপনার কার্ট খালি।",
  too_many_items: "একসাথে সর্বোচ্চ ৫০টি আলাদা পণ্য অর্ডার করা যাবে।",
  invalid_quantity: "পণ্যের পরিমাণ সঠিক নয়।",
  unavailable: "একটি পণ্য আর পাওয়া যাচ্ছে না। কার্ট থেকে সরিয়ে দিন।",
  insufficient_stock: "একটি পণ্যের পর্যাপ্ত স্টক নেই। পরিমাণ কমিয়ে দিন।",
  no_delivery_zone: "ডেলিভারি চার্জ দেখতে জেলা নির্বাচন করুন।",
  invalid_coupon: "কুপনটি সঠিক নয়।",
  price_changed: "দাম পরিবর্তন হয়েছে। নতুন মোট দাম দেখে আবার অর্ডার করুন।",
  invalid_phone: "সঠিক মোবাইল নম্বর দিন।",
  invalid_name: "আপনার নাম লিখুন।",
  invalid_address: "আপনার সম্পূর্ণ ঠিকানা লিখুন।",
  cod_limit: "এত বড় অর্ডারে ক্যাশ অন ডেলিভারি পাওয়া যাবে না।",
  method_unavailable: "এই পেমেন্ট পদ্ধতি এখন চালু নেই।",
};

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
