"use server";
import { revalidatePath } from "next/cache";
import { refreshShop } from "@/lib/cache/refresh-shop";
import { CATALOG_TAG } from "@/lib/catalog/queries";
import { redirect } from "next/navigation";
import { z } from "zod";
import type { FormState } from "@/components/admin/action-form";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const supplierSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  name: z.string().trim().min(1, "Enter a name").max(120),
  contact_name: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  email: z.string().trim().email("Enter a valid email").optional().or(z.literal("")),
  address: z.string().trim().max(500).optional(),
  is_active: z.string().optional(),
});

export async function saveSupplier(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("inventory.write");
  const p = supplierSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const { id, ...v } = p.data;
  const row = {
    name: v.name,
    contact_name: v.contact_name || null,
    phone: v.phone || null,
    email: v.email || null,
    address: v.address || null,
    is_active: id ? v.is_active === "on" : true,
  };
  const db = await createSupabaseServerClient();
  const { data, error } = id
    ? await db.from("suppliers").update(row).eq("id", id).select("id")
    : await db.from("suppliers").insert(row).select("id");
  if (error || !data.length) return { error: "Couldn't save. Reload the page and try again." };
  revalidatePath("/admin/suppliers");
  return { ok: id ? "Updated." : "Supplier added." };
}

/** Parses lines of "SKU, quantity, unit cost in taka". */
function parsePoLines(text: string) {
  const lines: { sku: string; quantity: number; cost: number }[] = [];
  for (const [i, raw] of text.split(/\r?\n/).entries()) {
    const line = raw.trim();
    if (!line) continue;
    const [sku, qty, cost] = line.split(/[,\t]/).map((s) => s.trim());
    const quantity = Number(qty);
    const unitCost = Number(cost);
    if (!sku || !Number.isInteger(quantity) || quantity <= 0 || !Number.isFinite(unitCost) || unitCost < 0)
      return { error: `Line ${i + 1} is not valid. Write: SKU, quantity, unit cost` };
    lines.push({ sku, quantity, cost: Math.round(unitCost * 100) });
  }
  if (!lines.length) return { error: "Enter at least one product." };
  return { lines };
}

const poSchema = z.object({
  supplier_id: z.string().uuid("Choose a supplier"),
  expected_at: z.string().optional(),
  notes: z.string().trim().max(1000).optional(),
  lines: z.string(),
});

export async function createPurchaseOrder(_: FormState, form: FormData): Promise<FormState> {
  const ctx = await requirePermission("inventory.write");
  const p = poSchema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0]?.message };
  const parsed = parsePoLines(p.data.lines);
  if ("error" in parsed) return { error: parsed.error };
  const db = await createSupabaseServerClient();
  const skus = [...new Set(parsed.lines.map((l) => l.sku))];
  const { data: variants, error: unread } = await db.from("product_variants").select("id, sku").in("sku", skus);
  if (unread) return { error: "Couldn't read the products. Try again." };
  const bySku = new Map((variants ?? []).map((v) => [String(v.sku).toLowerCase(), v.id as string]));
  const missing = skus.filter((s) => !bySku.has(s.toLowerCase()));
  if (missing.length) return { error: `SKU not found: ${missing.join(", ")}` };

  const { data: number, error: numErr } = await db.rpc("next_purchase_order_number");
  if (numErr || !number) return { error: "Couldn't create the order number." };
  const { data: po, error } = await db
    .from("purchase_orders")
    .insert({
      number,
      supplier_id: p.data.supplier_id,
      status: "ordered",
      expected_at: p.data.expected_at || null,
      notes: p.data.notes || null,
      created_by: ctx.userId,
    })
    .select("id")
    .single();
  if (error || !po) return { error: "Couldn't create the order." };
  const { error: itemErr } = await db.from("purchase_order_items").insert(
    parsed.lines.map((l) => ({
      purchase_order_id: po.id,
      variant_id: bySku.get(l.sku.toLowerCase())!,
      quantity: l.quantity,
      unit_cost: l.cost,
    })),
  );
  if (itemErr) {
    await db.from("purchase_orders").delete().eq("id", po.id);
    return { error: "Couldn't add the products." };
  }
  revalidatePath("/admin/suppliers");
  redirect(`/admin/suppliers/po/${po.id}`);
}

export async function receivePurchaseOrder(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("inventory.write");
  const id = String(form.get("id") ?? "");
  const db = await createSupabaseServerClient();
  const { error } = await db.rpc("receive_purchase_order", { p_po: id });
  if (error)
    return { error: error.message.includes("po_closed") ? "This order is already closed." : "Couldn't add stock." };
  refreshShop(CATALOG_TAG); // received goods change what shoppers can buy
  revalidatePath(`/admin/suppliers/po/${id}`);
  revalidatePath("/admin/inventory");
  return { ok: "Goods received, stock increased." };
}

export async function cancelPurchaseOrder(_: FormState, form: FormData): Promise<FormState> {
  await requirePermission("inventory.write");
  const id = String(form.get("id") ?? "");
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("purchase_orders")
    .update({ status: "cancelled" })
    .eq("id", id)
    .in("status", ["draft", "ordered"])
    .select("id");
  if (error) return { error: "Couldn't cancel." };
  if (!data.length) return { error: "This order was already received or cancelled. Reload the page." };
  revalidatePath(`/admin/suppliers/po/${id}`);
  return { ok: "Cancelled." };
}
