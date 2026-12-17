"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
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
  revalidatePath(`/admin/orders/${parsed.data.number}`);
  return { ok: "Status updated." };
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
    return { ok: `Courier status: ${status}` };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Couldn't check the courier." };
  }
}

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
});

const editLabels: Record<string, string> = {
  customer_name: "name",
  phone: "phone",
  email: "email",
  address_line: "address",
  customer_note: "customer note",
};

/**
 * Edits the contact and address details of an order. Items, prices and totals are never changed here, so
 * the order's history stays intact. The change is written to the order's notes with who made it.
 */
export async function updateOrderDetails(_: ActionState, form: FormData): Promise<ActionState> {
  const ctx = await requirePermission("orders.write");
  const parsed = editSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: parsed.error.issues[0]?.message };
  const { orderId, number, ...next } = parsed.data;
  const db = createSupabaseAdminClient();
  const { data: before, error: readError } = await db
    .from("orders")
    .select("customer_name,phone,email,address_line,customer_note")
    .eq("id", orderId)
    .single();
  if (readError || !before) return { error: "Order not found." };
  const patch = {
    customer_name: next.customer_name,
    phone: next.phone,
    email: next.email || null,
    address_line: next.address_line,
    customer_note: next.customer_note || null,
  };
  const old = before as Record<string, string | null>;
  const changed = (Object.keys(patch) as (keyof typeof patch)[]).filter((k) => (old[k] ?? null) !== patch[k]);
  if (!changed.length) return { ok: "Nothing changed." };
  const { error } = await db.from("orders").update(patch).eq("id", orderId);
  if (error) return { error: "The order couldn't be updated." };
  const lines = changed.map((k) => `${editLabels[k]}: "${old[k] ?? ""}" → "${patch[k] ?? ""}"`);
  await db
    .from("order_notes")
    .insert({ order_id: orderId, author_id: ctx.userId, body: `Order details edited. ${lines.join("; ")}` });
  revalidatePath(`/admin/orders/${number}`);
  return { ok: "Order updated." };
}
