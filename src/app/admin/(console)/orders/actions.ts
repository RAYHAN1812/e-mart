"use server";
import { revalidatePath } from "next/cache";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { HISTORY_PREFIX } from "@/lib/order-history";
import { orderStatuses } from "@/lib/order-status";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ActionState = { ok?: string; error?: string };

const statusSchema = z
  .object({
    orderId: z.string().uuid(),
    number: z.string(),
    to: z.enum(orderStatuses),
    note: z.string().trim().max(500).optional(),
  })
  .refine((v) => v.to !== "cancelled" || (v.note && v.note.length >= 3), {
    message: "Give a reason for cancelling",
    path: ["note"],
  });

/** Status changes go through set_order_status, which checks the allowed transitions and the permission again. */
export async function changeOrderStatus(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("orders.write");
  const parsed = statusSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { error } = await db.rpc("set_order_status", {
    p_order_id: parsed.data.orderId,
    p_to: parsed.data.to,
    p_note: parsed.data.note || null,
  });
  if (error)
    return {
      error: error.message.includes("transition")
        ? "That status change isn't allowed from the current status."
        : error.message,
    };
  // Cancelling or returning puts the goods back in stock: shoppers should see that now, not after the next refresh.
  if (parsed.data.to === "cancelled" || parsed.data.to === "returned") refreshShop(CATALOG_TAG);
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  return { ok: "Status updated." };
}

const deleteRefusals: Record<string, string> = {
  order_has_parcel:
    "This order has a courier parcel. Cancel the parcel with the courier first and wait until its status here says cancelled.",
  order_is_shipped: "This order is on its way. Mark it returned first, then delete it.",
  order_not_found: "This order no longer exists.",
};

/** Permanently removes one order with everything that belongs to it. delete_order checks the permission and the parcel again. */
export async function deleteOrder(orderId: string): Promise<ActionState> {
  await requirePermission("orders.write");
  if (!z.string().uuid().safeParse(orderId).success) return { error: "Unknown order." };
  const db = await createSupabaseServerClient();
  const { data: number, error } = await db.rpc("delete_order", { p_order_id: orderId });
  if (error)
    return {
      error:
        deleteRefusals[error.message] ??
        (error.code === "PGRST202"
          ? "Deleting orders needs a database update that this shop doesn't have yet."
          : "Couldn't delete the order. Nothing was changed."),
    };
  // Stock the order held is free again.
  refreshShop(CATALOG_TAG);
  revalidatePath("/admin/orders");
  return { ok: `Order ${number} was deleted permanently.` };
}

const noteSchema = z.object({
  orderId: z.string().uuid(),
  number: z.string(),
  body: z.string().trim().min(1, "Write a note").max(4000),
});

export async function addOrderNote(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requirePermission("orders.read");
  const parsed = noteSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await createSupabaseServerClient();
  const { error } = await db
    .from("order_notes")
    .insert({ order_id: parsed.data.orderId, body: parsed.data.body, author_id: ctx.userId });
  if (error) return { error: "The note couldn't be saved." };
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  return { ok: "Note added." };
}

const bookSchema = z.object({
  orderId: z.string().uuid(),
  number: z.string(),
  courier: z.enum(["steadfast", "pathao"]),
});

/** Books the order with Steadfast or Pathao. Keys stay on the server; see lib/couriers. */
export async function bookShipment(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("orders.write");
  const parsed = bookSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Choose a courier." };
  const { bookCourier } = await import("@/lib/couriers/book");
  const result = await bookCourier(parsed.data.orderId, parsed.data.courier);
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  revalidatePath("/admin/couriers");
  revalidatePath("/admin/suppliers");
  return result;
}

const refreshSchema = z.object({ shipmentId: z.string().uuid(), number: z.string() });

/** Asks the courier for the latest delivery status, for when a webhook was missed. */
export async function refreshShipment(_: ActionState, form: FormData): Promise<ActionState> {
  await requirePermission("orders.write");
  const parsed = refreshSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Unknown shipment." };
  const db = await createSupabaseServerClient();
  const { data: s } = await db
    .from("shipments")
    .select("courier, consignment_id")
    .eq("id", parsed.data.shipmentId)
    .maybeSingle<{ courier: string; consignment_id: string | null }>();
  if (!s?.consignment_id || (s.courier !== "steadfast" && s.courier !== "pathao"))
    return { error: "This shipment can't be checked with a courier." };
  try {
    const { applyCourierUpdate } = await import("@/lib/couriers/book");
    const status =
      s.courier === "steadfast"
        ? await (await import("@/lib/couriers/steadfast")).steadfastStatus(s.consignment_id)
        : await (await import("@/lib/couriers/pathao")).pathaoStatus(s.consignment_id);
    await applyCourierUpdate(s.courier, s.consignment_id, status, { source: "manual_refresh", status });
    revalidatePath(`/admin/orders/${parsed.data.number}`);
    revalidatePath("/admin/couriers");
    revalidatePath("/admin/suppliers");
    return { ok: `Courier status: ${status}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't check the courier." };
  }
}

const lineSchema = z.object({
  id: z.string().uuid(),
  variant_id: z.union([z.literal(""), z.string().uuid()]),
  quantity: z.number().int().min(1).max(999),
  unit_price: z.number().int().min(0).max(100_000_000),
});

const editSchema = z.object({
  orderId: z.string().uuid(),
  number: z.string(),
  customer_name: z.string().trim().min(2, "Enter the customer name").max(120),
  phone: z
    .string()
    .trim()
    .regex(/^01[3-9][0-9]{8}$/, "Enter a valid 11 digit mobile number"),
  email: z.union([z.literal(""), z.string().trim().email("Enter a valid email").max(200)]),
  address_line: z.string().trim().min(5, "Enter the full address").max(500),
  customer_note: z.string().trim().max(1000),
  delivery_fee: z.number().int().min(0).max(100_000_000),
  lines: z.array(lineSchema).min(1, "An order needs at least one product"),
});

const RESERVED_STATUSES = ["pending", "confirmed", "processing", "packed"];
const taka = (p: number) => `৳${(p / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;

/**
 * Edits an order: contact and address, each line's variant, quantity and price, and the delivery charge.
 * Totals are recomputed here from the lines (the browser's totals are only a preview). Held stock is moved
 * with the change while the order is still before shipping. What changed, with the old values, is written to
 * the order's notes as history, so the original details are never lost.
 */
export async function saveOrderEdit(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requirePermission("orders.write");
  let raw: unknown;
  try {
    raw = { ...Object.fromEntries(form), lines: JSON.parse(String(form.get("lines") ?? "[]")) };
  } catch {
    return { error: "The order lines couldn't be read." };
  }
  const f = raw as Record<string, unknown>;
  f.delivery_fee = Math.round(Number(f.delivery_fee) * 100);
  const parsed = editSchema.safeParse(f);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the fields." };
  const { orderId, number, lines, delivery_fee, ...contact } = parsed.data;
  const db = createSupabaseAdminClient();

  const { data: order } = await db
    .from("orders")
    .select(
      "status,customer_name,phone,email,address_line,customer_note,delivery_fee,discount_total,tax_total,tax_included,subtotal,grand_total",
    )
    .eq("id", orderId)
    .single();
  if (!order) return { error: "Order not found." };
  const { data: items } = await db
    .from("order_items")
    .select("id,product_id,variant_id,product_name,variant_title,sku,unit_price,quantity,line_total,discount_allocated")
    .eq("order_id", orderId);
  const byId = new Map((items ?? []).map((i) => [i.id as string, i]));
  if (lines.length !== byId.size || lines.some((l) => !byId.has(l.id)))
    return { error: "The order changed while you were editing. Reload and try again." };

  // Variants may only be swapped within the same product.
  // A line whose variant was deleted comes back with an empty variant and keeps its stored values.
  const variantIds = [...new Set(lines.map((l) => l.variant_id).filter(Boolean))];
  const { data: variants, error: variantError } = variantIds.length
    ? await db.from("product_variants").select("id,product_id,title,sku").in("id", variantIds)
    : { data: [], error: null };
  if (variantError) return { error: "Couldn't check the variants. Try again." };
  const vmap = new Map((variants ?? []).map((v) => [v.id as string, v]));
  for (const l of lines) {
    const it = byId.get(l.id)!;
    if (!l.variant_id) {
      if (it.variant_id) return { error: `Pick a variant of "${it.product_name}" for that line.` };
      continue;
    }
    const v = vmap.get(l.variant_id);
    if (!v || !it.product_id || v.product_id !== it.product_id) {
      if (v && l.variant_id === it.variant_id) continue;
      return { error: `Pick a variant of "${it.product_name}" for that line.` };
    }
  }

  const next = lines.map((l) => {
    const it = byId.get(l.id)!;
    const v = l.variant_id ? vmap.get(l.variant_id)! : null;
    const same = l.variant_id === (it.variant_id ?? "");
    // An untouched line keeps its total: a pack price needn't divide evenly by its quantity.
    const lineTotal =
      l.unit_price === Number(it.unit_price) && l.quantity === it.quantity
        ? Number(it.line_total)
        : l.unit_price * l.quantity;
    return {
      id: l.id,
      old: it,
      variant_id: l.variant_id || null,
      // The name of the pack the customer chose stays until staff choose another option.
      variant_title: v && !same ? (v.title as string) : (it.variant_title as string | null),
      sku: v && !same ? String(v.sku) : (it.sku as string | null),
      unit_price: l.unit_price,
      quantity: l.quantity,
      line_total: lineTotal,
      discount_allocated: Math.min(Number(it.discount_allocated ?? 0), lineTotal),
    };
  });
  const subtotal = next.reduce((n, l) => n + l.line_total, 0);
  const discount = Math.min(Number(order.discount_total), subtotal);
  const grand = subtotal - discount + delivery_fee + (order.tax_included ? 0 : Number(order.tax_total));

  // Stock held for this order follows the lines while it is still before shipping.
  const holdsStock = RESERVED_STATUSES.includes(String(order.status));
  const moves: { variant: string; delta: number }[] = [];
  if (holdsStock) {
    for (const l of next) {
      const oldVariant = l.old.variant_id as string | null;
      if (!l.variant_id) continue;
      if (oldVariant === l.variant_id) {
        if (l.quantity !== l.old.quantity)
          moves.push({ variant: l.variant_id, delta: l.quantity - Number(l.old.quantity) });
      } else {
        if (oldVariant) moves.push({ variant: oldVariant, delta: -Number(l.old.quantity) });
        moves.push({ variant: l.variant_id, delta: l.quantity });
      }
    }
  }
  const applied: { variant: string; delta: number }[] = [];
  const undo = async () => {
    for (const m of applied.reverse())
      await db.rpc("apply_stock_movement", {
        p_variant_id: m.variant,
        p_reason: m.delta > 0 ? "order_released" : "order_reserved",
        p_on_hand_change: 0,
        p_reserved_change: -m.delta,
        p_reference_type: "order",
        p_reference_id: orderId,
      });
  };
  for (const m of moves.sort((a, b) => a.delta - b.delta)) {
    const { data: lvl } = await db
      .from("inventory_levels")
      .select("track_inventory")
      .eq("variant_id", m.variant)
      .maybeSingle();
    if (lvl && !lvl.track_inventory) continue;
    const { error } = await db.rpc("apply_stock_movement", {
      p_variant_id: m.variant,
      p_reason: m.delta > 0 ? "order_reserved" : "order_released",
      p_on_hand_change: 0,
      p_reserved_change: m.delta,
      p_reference_type: "order",
      p_reference_id: orderId,
    });
    if (error) {
      await undo();
      return { error: "Not enough stock for that change." };
    }
    applied.push(m);
  }

  if (moves.length) refreshShop(CATALOG_TAG); // reserved stock changed

  const restoreItems = async () => {
    for (const l of next) {
      const o = l.old;
      await db
        .from("order_items")
        .update({
          variant_id: o.variant_id,
          variant_title: o.variant_title,
          sku: o.sku,
          unit_price: o.unit_price,
          quantity: o.quantity,
          line_total: o.line_total,
          discount_allocated: o.discount_allocated,
        })
        .eq("id", l.id);
    }
  };
  for (const l of next) {
    const { error } = await db
      .from("order_items")
      .update({
        variant_id: l.variant_id,
        variant_title: l.variant_title,
        sku: l.sku,
        unit_price: l.unit_price,
        quantity: l.quantity,
        line_total: l.line_total,
        discount_allocated: l.discount_allocated,
      })
      .eq("id", l.id);
    if (error) {
      await restoreItems();
      await undo();
      return { error: "The order lines couldn't be saved. Your earlier details were restored." };
    }
  }
  const patch = {
    customer_name: contact.customer_name,
    phone: contact.phone,
    email: contact.email || null,
    address_line: contact.address_line,
    customer_note: contact.customer_note || null,
    subtotal,
    discount_total: discount,
    delivery_fee,
    grand_total: grand,
  };
  const { error: orderError } = await db.from("orders").update(patch).eq("id", orderId);
  if (orderError) {
    await restoreItems();
    await undo();
    return { error: "The order totals couldn't be saved. Your earlier details were restored." };
  }

  const old = order as unknown as Record<string, string | number | null>;
  const changes: string[] = [];
  for (const k of ["customer_name", "phone", "email", "address_line", "customer_note"] as const)
    if ((old[k] ?? null) !== (patch[k] ?? null))
      changes.push(`${k.replace("_", " ")}: "${old[k] ?? ""}" → "${patch[k] ?? ""}"`);
  for (const l of next) {
    const o = l.old;
    const bits: string[] = [];
    if (o.variant_id !== l.variant_id) bits.push(`variant "${o.variant_title}" → "${l.variant_title}"`);
    if (o.quantity !== l.quantity) bits.push(`quantity ${o.quantity} → ${l.quantity}`);
    if (Number(o.unit_price) !== l.unit_price) bits.push(`price ${taka(Number(o.unit_price))} → ${taka(l.unit_price)}`);
    if (bits.length) changes.push(`${o.product_name}: ${bits.join(", ")}`);
  }
  if (Number(old.delivery_fee) !== delivery_fee)
    changes.push(`delivery ${taka(Number(old.delivery_fee))} → ${taka(delivery_fee)}`);
  if (Number(old.grand_total) !== grand) changes.push(`total ${taka(Number(old.grand_total))} → ${taka(grand)}`);
  if (!changes.length) return { ok: "Nothing changed." };
  const { error: noteError } = await db
    .from("order_notes")
    .insert({ order_id: orderId, author_id: ctx.userId, body: `${HISTORY_PREFIX}Order edited. ${changes.join("; ")}` });
  revalidatePath(`/admin/orders/${number}`);
  if (noteError)
    return { ok: "Order updated, but the edit history note couldn't be saved. Add a comment describing the change." };
  return { ok: "Order updated." };
}

const commentSchema = z.object({
  id: z.string().uuid(),
  number: z.string(),
  body: z.string().trim().min(1, "Write a comment").max(4000),
});

/** Admins can change or remove only their own comments, never the system's edit history. */
async function ownComment(id: string, userId: string) {
  const db = createSupabaseAdminClient();
  const { data } = await db.from("order_notes").select("author_id,body").eq("id", id).maybeSingle();
  if (!data || data.author_id !== userId || String(data.body).startsWith(HISTORY_PREFIX)) return null;
  return db;
}

export async function editOrderComment(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requirePermission("orders.read");
  const parsed = commentSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const db = await ownComment(parsed.data.id, ctx.userId);
  if (!db) return { error: "You can only edit your own comments." };
  const { data, error } = await db
    .from("order_notes")
    .update({ body: parsed.data.body })
    .eq("id", parsed.data.id)
    .select("id");
  if (error || !data.length) return { error: "The comment couldn't be saved. Reload the page and try again." };
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  return { ok: "Comment updated." };
}

export async function deleteOrderComment(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requirePermission("orders.read");
  const parsed = commentSchema.pick({ id: true, number: true }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Comment not found." };
  const db = await ownComment(parsed.data.id, ctx.userId);
  if (!db) return { error: "You can only delete your own comments." };
  const { error } = await db.from("order_notes").delete().eq("id", parsed.data.id);
  if (error) return { error: "The comment couldn't be deleted." };
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  return { ok: "Comment deleted." };
}
