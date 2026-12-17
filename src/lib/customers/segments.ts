export type Segment = "new" | "returning" | "frequent" | "vip" | "inactive";

export const segmentLabels: Record<Segment, string> = {
  new: "New",
  returning: "Returning",
  frequent: "Frequent",
  vip: "VIP",
  inactive: "Inactive",
};

/** VIP: spent at least this much (integer paisa, so ৳20,000). */
export const VIP_SPEND = 2_000_000;
const INACTIVE_DAYS = 90;

/**
 * A customer's segment from their real order history. The first matching rule wins:
 * inactive (no order in 90 days), VIP (high spend or 10+ orders), frequent (5+), returning (2+), new.
 */
export function segmentOf(
  c: { order_count: number; total_spent: number; last_order_at: string | null },
  now: Date = new Date(),
): Segment {
  if (c.order_count <= 0) return "new";
  const last = c.last_order_at ? new Date(c.last_order_at).getTime() : 0;
  if (last && now.getTime() - last > INACTIVE_DAYS * 86_400_000) return "inactive";
  if (c.total_spent >= VIP_SPEND || c.order_count >= 10) return "vip";
  if (c.order_count >= 5) return "frequent";
  if (c.order_count >= 2) return "returning";
  return "new";
}
