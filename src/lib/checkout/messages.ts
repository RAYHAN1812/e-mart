/** Zod-free text for the browser: importing the schema file would ship the validation library to every shopper. */

/** Bangla messages for errors returned by compute_quote and place_order. */
export const quoteErrorText: Record<string, string> = {
  empty_cart: "আপনার কার্ট খালি।",
  too_many_items: "একসাথে সর্বোচ্চ ৫০টি আলাদা পণ্য অর্ডার করা যাবে।",
  invalid_quantity: "পণ্যের পরিমাণ সঠিক নয়।",
  unavailable: "একটি পণ্য আর পাওয়া যাচ্ছে না। কার্ট থেকে সরিয়ে দিন।",
  pack_changed: "এই প্যাকেজটি পরিবর্তন হয়েছে। পেজটি রিফ্রেশ করে আবার নির্বাচন করুন।",
  insufficient_stock: "একটি পণ্যের পর্যাপ্ত স্টক নেই। পরিমাণ কমিয়ে দিন।",
  no_delivery_zone: "ডেলিভারি চার্জ দেখতে জেলা নির্বাচন করুন।",
  area_closed: "এই এলাকায় এখন ডেলিভারি দেওয়া হচ্ছে না। অন্য এলাকা নির্বাচন করুন।",
  invalid_coupon: "কুপনটি সঠিক নয়।",
  price_changed: "দাম পরিবর্তন হয়েছে। নতুন মোট দাম দেখে আবার অর্ডার করুন।",
  invalid_phone: "সঠিক মোবাইল নম্বর দিন।",
  invalid_name: "আপনার নাম লিখুন।",
  invalid_address: "আপনার সম্পূর্ণ ঠিকানা লিখুন।",
  cod_limit: "এত বড় অর্ডারে ক্যাশ অন ডেলিভারি পাওয়া যাবে না।",
  method_unavailable: "এই পেমেন্ট পদ্ধতি এখন চালু নেই।",
};

/** Same rule as bdPhone in schema.ts (the server re-validates with it). */
export function isBdPhone(value: string): boolean {
  return /^01[3-9]\d{8}$/.test(
    value
      .trim()
      .replace(/[\s-]/g, "")
      .replace(/^\+?88/, ""),
  );
}
