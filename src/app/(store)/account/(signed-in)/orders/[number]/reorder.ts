"use server";
import { getCurrentUser } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand/get-brand";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ReorderResult =
  | { ok: true; lines: { variantId: string; productId: string; quantity: number }[]; skipped: string[] }
  | { ok: false; error: string };

/**
 * The items of one of the signed-in customer's past orders that can be bought again today.
 * Nothing is ordered here: the browser puts these in the cart, and checkout re-prices everything
 * (current prices, offers and stock) on the server before the customer confirms.
 */
export async function reorderLines(number: string): Promise<ReorderResult> {
  if (!(await getBrand()).customerMemory) return { ok: false, error: "Reorder is not available." };
  if (!(await getCurrentUser())) return { ok: false, error: "Please sign in again." };
  const db = await createSupabaseServerClient();
  const { data: order } = await db
    .from("orders")
    .select("items:order_items(variant_id, product_id, product_name, quantity)")
    .eq("number", number.toUpperCase().slice(0, 40))
    .maybeSingle();
  if (!order) return { ok: false, error: "Order not found." };
  const items = order.items as {
    variant_id: string | null;
    product_id: string | null;
    product_name: string;
    quantity: number;
  }[];
  const ids = items.map((i) => i.variant_id).filter((v): v is string => !!v);
  const { data: live } = ids.length
    ? await db
        .from("product_variants")
        .select(
          "id, product_id, is_active, product:products!inner(status), inventory:inventory_levels(on_hand, reserved, track_inventory)",
        )
        .in("id", ids)
    : { data: [] };
  const byId = new Map(
    (
      (live ?? []) as unknown as {
        id: string;
        product_id: string;
        is_active: boolean;
        product: { status: string };
        inventory: { on_hand: number; reserved: number; track_inventory: boolean } | null;
      }[]
    ).map((v) => [v.id, v]),
  );
  const lines: { variantId: string; productId: string; quantity: number }[] = [];
  const skipped: string[] = [];
  for (const i of items) {
    const v = i.variant_id ? byId.get(i.variant_id) : undefined;
    const stock = !v?.inventory
      ? 0
      : v.inventory.track_inventory
        ? Math.max(v.inventory.on_hand - v.inventory.reserved, 0)
        : 999;
    if (!v || !v.is_active || v.product.status !== "active" || stock <= 0) {
      skipped.push(i.product_name);
      continue;
    }
    lines.push({ variantId: v.id, productId: v.product_id, quantity: Math.min(i.quantity, stock, 99) });
  }
  return { ok: true, lines, skipped };
}
