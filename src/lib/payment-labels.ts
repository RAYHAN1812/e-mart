/** Bangla names for payment methods and payment states, shared by the shop, emails and admin. */
export const paymentMethodLabel: Record<string, string> = {
  cod: "ক্যাশ অন ডেলিভারি",
  bkash: "বিকাশ",
  nagad: "নগদ",
  rocket: "রকেট",
  sslcommerz: "কার্ড বা অনলাইন ব্যাংকিং",
};

export const paymentStatusLabel: Record<string, string> = {
  unpaid: "পেমেন্ট বাকি",
  pending: "পেমেন্ট যাচাই হচ্ছে",
  paid: "পেমেন্ট সম্পন্ন",
  partially_refunded: "আংশিক রিফান্ড",
  refunded: "রিফান্ড হয়েছে",
  failed: "পেমেন্ট ব্যর্থ",
};

export const payMethod = (m: string) => paymentMethodLabel[m] ?? m;
export const payStatus = (s: string) => paymentStatusLabel[s] ?? s;
