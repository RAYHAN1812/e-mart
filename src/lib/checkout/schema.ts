import { z } from "zod";
import { isKnownDistrict } from "@/lib/bd-locations";

/** Shared by the browser form and the server. The server always re-validates. */
export const bdPhone = z
  .string()
  .trim()
  .transform((v) => v.replace(/[\s-]/g, "").replace(/^\+?88/, ""))
  .pipe(z.string().regex(/^01[3-9]\d{8}$/, "সঠিক মোবাইল নম্বর দিন (০১XXXXXXXXX)"));

export const cartItems = z
  .array(z.object({ variant_id: z.string().uuid(), quantity: z.number().int().min(1).max(99) }))
  .min(1, "কার্ট খালি")
  .max(50);

export const paymentMethods = ["cod", "bkash", "nagad", "rocket", "sslcommerz"] as const;

export const checkoutSchema = z.object({
  checkoutKey: z.string().uuid(),
  draftKey: z.string().uuid().optional(),
  name: z.string().trim().min(2, "নাম লিখুন").max(120),
  phone: bdPhone,
  email: z
    .string()
    .trim()
    .max(200)
    .optional()
    .transform((v) => v || undefined)
    .pipe(z.string().email("সঠিক ইমেইল দিন").optional()),
  division: z.string().trim().min(1, "বিভাগ বেছে নিন").max(60),
  district: z.string().trim().refine(isKnownDistrict, "জেলা বেছে নিন"),
  area: z.string().trim().min(2, "এলাকা/উপজেলা লিখুন").max(120),
  address: z.string().trim().min(5, "পূর্ণ ঠিকানা লিখুন").max(300),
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
  too_many_items: "একবারে সর্বোচ্চ ৫০ রকম পণ্য অর্ডার করা যায়।",
  invalid_quantity: "পণ্যের পরিমাণ সঠিক নয়।",
  unavailable: "একটি পণ্য এখন আর পাওয়া যাচ্ছে না। কার্ট থেকে সরিয়ে দিন।",
  insufficient_stock: "একটি পণ্যের যথেষ্ট স্টক নেই। পরিমাণ কমিয়ে দিন।",
  no_delivery_zone: "ডেলিভারি চার্জ দেখতে জেলা বেছে নিন।",
  invalid_coupon: "কুপনটি সঠিক নয়।",
  price_changed: "দাম বদলে গেছে। নতুন মোট দেখে আবার অর্ডার করুন।",
  invalid_phone: "সঠিক মোবাইল নম্বর দিন।",
  invalid_name: "নাম লিখুন।",
  invalid_address: "পূর্ণ ঠিকানা লিখুন।",
  cod_limit: "এই পরিমাণের অর্ডারে ক্যাশ অন ডেলিভারি নেওয়া যায় না।",
  method_unavailable: "এই পেমেন্ট পদ্ধতি এখন চালু নেই।",
};

export const couponErrorText: Record<string, string> = {
  not_found: "এই কুপন কোডটি পাওয়া যায়নি।",
  not_started: "এই কুপন এখনো চালু হয়নি।",
  expired: "কুপনের মেয়াদ শেষ।",
  usage_limit_reached: "এই কুপন আর ব্যবহার করা যাবে না।",
  below_minimum: "এই কুপনের জন্য অর্ডারের পরিমাণ কম।",
  not_applicable: "কার্টের পণ্যে এই কুপন প্রযোজ্য নয়।",
  already_used: "আপনি এই কুপন আগেই ব্যবহার করেছেন।",
  first_order_only: "এই কুপন শুধু প্রথম অর্ডারের জন্য।",
};
