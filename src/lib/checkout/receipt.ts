import "server-only";
import { bnDigits, bnNum } from "@/lib/bn";
import { currentTimeMs } from "@/lib/landing/layout";
import { displayOrderNumber } from "@/lib/order-number";
import type { OrderStatus } from "@/lib/order-status";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { takaOf } from "@/lib/tracking/data-layer";
import { purchaseCustomer, shouldTrackPurchase } from "@/lib/tracking/purchase";
import { getUiSettings } from "@/lib/ui-settings/get";
import { fillTemplate } from "@/lib/ui-settings/schema";
import type { Receipt } from "./types";

export type PlacedOrder = {
  number: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: string;
  customer_name: string;
  phone: string;
  district: string;
  area: string;
  address_line: string;
  subtotal: number;
  coupon_code: string | null;
  discount_total: number;
  delivery_fee: number;
  tax_total: number;
  placed_at: string;
  grand_total: number;
  delivery_min_days: number;
  delivery_max_days: number;
  /** Where it was ordered: "checkout", "buy_now" or "landing:<slug>". */
  source: string | null;
  order_items: {
    product_id: string | null;
    product_name: string;
    variant_title: string;
    quantity: number;
    line_total: number;
    discount_allocated: number;
  }[];
};

const statusBn: Record<OrderStatus, string> = {
  pending: "অপেক্ষমাণ",
  confirmed: "নিশ্চিত",
  processing: "প্রস্তুত হচ্ছে",
  packed: "প্যাক করা হয়েছে",
  shipped: "পাঠানো হয়েছে",
  out_for_delivery: "ডেলিভারির পথে",
  delivered: "ডেলিভারি হয়েছে",
  cancelled: "বাতিল",
  returned: "ফেরত এসেছে",
  refunded: "টাকা ফেরত দেওয়া হয়েছে",
};

/**
 * A saved order as its customer sees it, on the confirmation page and in the message shown where they ordered.
 * It needs the order's own secret token, so nobody can read an order by guessing its number.
 */
export async function getReceipt(
  number: string,
  token: string,
): Promise<{ order: PlacedOrder; receipt: Receipt } | null> {
  if (!/^[0-9a-f]{32}$/.test(token)) return null;
  const db = createSupabaseAdminClient();
  const { data: o } = await db
    .from("orders")
    .select(
      "number, status, payment_method, payment_status, customer_name, phone, district, area, address_line, subtotal, coupon_code, discount_total, delivery_fee, tax_total, placed_at, grand_total, delivery_min_days, delivery_max_days, source:attribution->>source, order_items(product_id, product_name, variant_title, quantity, line_total, discount_allocated)",
    )
    .eq("number", number)
    .eq("tracking_token", token)
    .maybeSingle<PlacedOrder>();
  if (!o) return null;
  const { data: tids } = await db
    .from("products")
    .select("id, public_id, categories(name), brands(name)")
    .in(
      "id",
      o.order_items.map((i) => i.product_id).filter((x): x is string => !!x),
    );
  const trackIds = Object.fromEntries((tids ?? []).map((r) => [r.id as string, String(r.public_id ?? r.id)]));
  const categories = Object.fromEntries(
    ((tids ?? []) as unknown as { id: string; categories: { name: string } | null }[]).map((r) => [
      r.id,
      r.categories?.name,
    ]),
  );
  const brands = Object.fromEntries(
    ((tids ?? []) as unknown as { id: string; brands: { name: string } | null }[]).map((r) => [r.id, r.brands?.name]),
  );
  const ui = (await getUiSettings()).texts;
  const shownNumber = displayOrderNumber(o.number);
  return {
    order: o,
    receipt: {
      number: shownNumber,
      // Each text is the owner's; a blank one shows nothing.
      heading: ui.thanksHeading,
      message: fillTemplate(ui.confirmMessage, { number: shownNumber, phone: bnDigits(o.phone) }),
      status: [
        fillTemplate(ui.statusLine, { status: statusBn[o.status] ?? o.status }),
        fillTemplate(ui.estimatedDelivery, { min: bnNum(o.delivery_min_days), max: bnNum(o.delivery_max_days) }),
      ]
        .filter(Boolean)
        .join(" "),
      lines: o.order_items.map((i) => ({
        name: i.product_name,
        variant: i.variant_title === "Default" ? "" : i.variant_title,
        quantity: i.quantity,
        total: i.line_total,
      })),
      subtotal: o.subtotal,
      discount: o.discount_total,
      delivery: o.delivery_fee,
      total: o.grand_total,
      purchase: shouldTrackPurchase(o, currentTimeMs())
        ? {
            transactionId: o.number,
            value: takaOf(o.subtotal),
            shipping: takaOf(o.delivery_fee),
            ...(o.coupon_code ? { coupon: o.coupon_code } : {}),
            items: o.order_items.map((i, n) => ({
              item_id: (i.product_id && trackIds[i.product_id]) || i.product_id || `${o.number}-${n + 1}`,
              item_name: i.product_name,
              item_variant: i.variant_title || "Default",
              ...(i.product_id && brands[i.product_id] ? { item_brand: brands[i.product_id] } : {}),
              ...(i.product_id && categories[i.product_id] ? { item_category: categories[i.product_id] } : {}),
              price: takaOf(Math.round(i.line_total / Math.max(i.quantity, 1))),
              quantity: i.quantity,
              discount: takaOf(Math.round(i.discount_allocated / Math.max(i.quantity, 1))),
            })),
            customer: purchaseCustomer(o),
          }
        : null,
    },
  };
}
