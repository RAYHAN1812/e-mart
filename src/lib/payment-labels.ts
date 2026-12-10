/** Bangla names for payment methods and payment states, shared by the shop, emails and admin. */
export const paymentMethodLabel: Record<string, string> = {
  cod: "Cash on delivery",
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
  sslcommerz: "Card or online banking",
};

export const paymentStatusLabel: Record<string, string> = {
  unpaid: "Payment due",
  pending: "Verifying payment",
  paid: "Payment complete",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
  failed: "Payment failed",
};

export const payMethod = (m: string) => paymentMethodLabel[m] ?? m;
export const payStatus = (s: string) => paymentStatusLabel[s] ?? s;
