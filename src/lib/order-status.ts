export const orderStatuses = [
  "pending",
  "confirmed",
  "processing",
  "packed",
  "shipped",
  "out_for_delivery",
  "delivered",
  "cancelled",
  "returned",
  "refunded",
] as const;
export type OrderStatus = (typeof orderStatuses)[number];

export const orderStatusLabel: Record<OrderStatus, string> = {
  pending: "অপেক্ষমাণ",
  confirmed: "নিশ্চিত",
  processing: "প্রস্তুত হচ্ছে",
  packed: "প্যাক করা হয়েছে",
  shipped: "কুরিয়ারে পাঠানো হয়েছে",
  out_for_delivery: "ডেলিভারির পথে",
  delivered: "ডেলিভারি হয়েছে",
  cancelled: "বাতিল",
  returned: "ফেরত এসেছে",
  refunded: "রিফান্ড হয়েছে",
};

/** Allowed transitions. The database enforces the same table in Phase 3. */
const transitions: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["processing", "cancelled"],
  processing: ["packed", "cancelled"],
  packed: ["shipped", "cancelled"],
  shipped: ["out_for_delivery", "returned"],
  out_for_delivery: ["delivered", "returned"],
  delivered: ["returned"],
  cancelled: ["refunded"],
  returned: ["refunded"],
  refunded: [],
};

export function canTransition(from: OrderStatus, to: OrderStatus): boolean {
  return transitions[from].includes(to);
}

export function nextStatuses(from: OrderStatus): readonly OrderStatus[] {
  return transitions[from];
}

export type StatusTone = "neutral" | "info" | "progress" | "success" | "danger" | "warning";

export const orderStatusTone: Record<OrderStatus, StatusTone> = {
  pending: "warning",
  confirmed: "info",
  processing: "progress",
  packed: "progress",
  shipped: "progress",
  out_for_delivery: "progress",
  delivered: "success",
  cancelled: "danger",
  returned: "neutral",
  refunded: "neutral",
};
