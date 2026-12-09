import "server-only";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import type { OrderStatus } from "@/lib/order-status";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Signed-in shopper or a redirect to the sign-in page. Data below is read with the user's own session, so RLS applies. */
export async function requireCustomer(next: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/account/login?next=${encodeURIComponent(next)}`);
  return user;
}

export type OrderSummary = {
  id: string;
  number: string;
  status: OrderStatus;
  placed_at: string;
  grand_total: number;
  payment_method: string;
  payment_status: string;
  item_count: number;
};

export async function getMyOrders(): Promise<OrderSummary[]> {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("orders")
    .select("id, number, status, placed_at, grand_total, payment_method, payment_status, order_items(quantity)")
    .order("placed_at", { ascending: false })
    .limit(50);
  return (data ?? []).map(({ order_items, ...o }) => ({
    ...o,
    item_count: (order_items as { quantity: number }[]).reduce((s, i) => s + i.quantity, 0),
  })) as OrderSummary[];
}

export type OrderDetail = OrderSummary & {
  customer_name: string;
  phone: string;
  district: string;
  area: string;
  address_line: string;
  subtotal: number;
  discount_total: number;
  delivery_fee: number;
  coupon_code: string | null;
  items: {
    id: string;
    product_name: string;
    variant_title: string;
    sku: string;
    image_path: string | null;
    unit_price: number;
    quantity: number;
    line_total: number;
    product_id: string | null;
  }[];
};

export async function getMyOrder(number: string): Promise<OrderDetail | null> {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("orders")
    .select(
      "id, number, status, placed_at, grand_total, payment_method, payment_status, customer_name, phone, district, area, address_line, subtotal, discount_total, delivery_fee, coupon_code, items:order_items(id, product_name, variant_title, sku, image_path, unit_price, quantity, line_total, product_id)",
    )
    .eq("number", number.toUpperCase())
    .maybeSingle();
  if (!data) return null;
  return {
    ...data,
    item_count: data.items.reduce((s: number, i: { quantity: number }) => s + i.quantity, 0),
  } as OrderDetail;
}

export type Address = {
  id: string;
  label: string;
  recipient_name: string;
  phone: string;
  district: string;
  area: string;
  address_line: string;
  is_default: boolean;
};

export async function getMyAddresses(): Promise<Address[]> {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("addresses")
    .select("id, label, recipient_name, phone, district, area, address_line, is_default")
    .order("is_default", { ascending: false });
  return (data ?? []) as Address[];
}

export async function getMyProfile(userId: string) {
  const db = await createSupabaseServerClient();
  const { data } = await db.from("profiles").select("full_name, phone").eq("id", userId).maybeSingle();
  return { full_name: data?.full_name ?? "", phone: data?.phone ?? "" };
}
