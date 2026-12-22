import { cleanStyles, type TextStyles } from "@/lib/catalog/text-style";
import "server-only";
import { z } from "zod";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const productStatuses = ["draft", "active", "archived"] as const;
export const productStatusLabel = { draft: "Draft", active: "Active", archived: "Archived" } as const;

const filters = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum(productStatuses).optional().catch(undefined),
  category: z.string().uuid().optional().catch(undefined),
  stock: z.enum(["low", "out"]).optional().catch(undefined),
  page: z.coerce.number().int().min(1).max(1000).catch(1),
});
export type ProductFilters = z.infer<typeof filters>;
export const parseProductFilters = (sp: Record<string, string | string[] | undefined>) =>
  filters.parse(Object.fromEntries(Object.entries(sp).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v || undefined])));

export type AdminProductRow = {
  id: string;
  name: string;
  slug: string;
  status: (typeof productStatuses)[number];
  is_featured: boolean;
  updated_at: string;
  category_name: string;
  brand_name: string | null;
  variant_count: number;
  min_price: number | null;
  max_price: number | null;
  available: number;
  low_stock: boolean | null;
  image_path: string | null;
};
export const PRODUCTS_PER_PAGE = 30;

export async function listAdminProducts(f: ProductFilters) {
  const db = await createSupabaseServerClient();
  let q = db
    .from("admin_product_rows")
    .select("*", { count: "exact" })
    .order("updated_at", { ascending: false })
    .range((f.page - 1) * PRODUCTS_PER_PAGE, f.page * PRODUCTS_PER_PAGE - 1);
  if (f.q) q = q.ilike("name", `%${f.q.replace(/[%,()]/g, "")}%`);
  if (f.status) q = q.eq("status", f.status);
  if (f.category) q = q.eq("category_id", f.category);
  if (f.stock === "low") q = q.eq("low_stock", true);
  if (f.stock === "out") q = q.lte("available", 0);
  const { data, count } = await q;
  return { rows: (data ?? []) as AdminProductRow[], total: count ?? 0 };
}

export type Option = { id: string; name: string; depth?: number };

export async function getCategoryOptions(): Promise<Option[]> {
  const db = await createSupabaseServerClient();
  const { data } = await db.from("categories").select("id, name, parent_id, position").order("position").order("name");
  const rows = (data ?? []) as { id: string; name: string; parent_id: string | null }[];
  const out: Option[] = [];
  const walk = (parent: string | null, depth: number) =>
    rows
      .filter((r) => r.parent_id === parent)
      .forEach((r) => {
        out.push({ id: r.id, name: r.name, depth });
        walk(r.id, depth + 1);
      });
  walk(null, 0);
  return out;
}

export async function getBrandOptions(): Promise<Option[]> {
  const db = await createSupabaseServerClient();
  const { data } = await db.from("brands").select("id, name").order("name");
  return (data ?? []) as Option[];
}

export type EditableVariant = {
  id?: string;
  sku: string;
  title: string;
  options: Record<string, string>;
  price: number;
  compare_at_price: number | null;
  cost_price: number | null;
  is_default: boolean;
  is_active: boolean;
  low_stock_threshold: number;
  track_inventory: boolean;
  on_hand?: number;
  reserved?: number;
  initial_stock?: number;
};
export type EditableProduct = {
  id?: string;
  name: string;
  slug: string;
  category_id: string;
  brand_id: string | null;
  short_description: string;
  description: string;
  status: (typeof productStatuses)[number];
  is_featured: boolean;
  package_select: boolean;
  text_style: TextStyles;
  status_line: string;
  estimated_delivery_line: string;
  warranty: string;
  delivery_note: string;
  extra_delivery_fee: number;
  delivery_fee_inside: number | null;
  delivery_fee_outside: number | null;
  free_delivery_min_qty: number | null;
  seo_title: string;
  seo_description: string;
  variants: EditableVariant[];
  images: { storage_path: string; alt: string }[];
  specs: { group_name: string; label: string; value: string }[];
};

export async function getProductForEdit(id: string): Promise<EditableProduct | null> {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("products")
    .select(
      `id, name, slug, category_id, brand_id, short_description, description, status, is_featured, package_select, warranty, delivery_note, extra_delivery_fee, delivery_fee_inside, delivery_fee_outside, free_delivery_min_qty, seo_title, seo_description,
      variants:product_variants(id, sku, title, options, price, compare_at_price, is_default, is_active, position, inventory:inventory_levels(on_hand, reserved, low_stock_threshold, track_inventory)),
      images:product_images(storage_path, alt, position), specs:product_specs(group_name, label, value, position)`,
    )
    .eq("id", id)
    .maybeSingle();
  if (!data) return null;
  type V = Omit<EditableVariant, "cost_price" | "low_stock_threshold" | "track_inventory"> & {
    position: number;
    inventory: { on_hand: number; reserved: number; low_stock_threshold: number; track_inventory: boolean } | null;
  };
  const variants = (data.variants as unknown as V[]).filter((v) => v.is_active).sort((a, b) => a.position - b.position);
  const { data: costs } = await db.rpc("variant_costs", { p_variant_ids: variants.map((v) => v.id) });
  const cost = new Map(
    ((costs ?? []) as { variant_id: string; cost_price: number | null }[]).map((c) => [c.variant_id, c.cost_price]),
  );
  // Read separately so the editor still opens if this column isn't in the database yet.
  const styleRow = await db.from("products").select("text_style").eq("id", id).maybeSingle();
  const text_style = styleRow.error ? {} : cleanStyles((styleRow.data as { text_style?: unknown } | null)?.text_style);
  const linesRow = await db.from("products").select("status_line, estimated_delivery_line").eq("id", id).maybeSingle();
  const lines = (linesRow.error ? null : linesRow.data) as {
    status_line: string | null;
    estimated_delivery_line: string | null;
  } | null;
  const byPos = <T extends { position: number }>(a: T, b: T) => a.position - b.position;
  return {
    ...data,
    text_style,
    status_line: lines?.status_line ?? "",
    estimated_delivery_line: lines?.estimated_delivery_line ?? "",
    brand_id: data.brand_id,
    short_description: data.short_description ?? "",
    description: data.description ?? "",
    warranty: data.warranty ?? "",
    delivery_note: data.delivery_note ?? "",
    seo_title: data.seo_title ?? "",
    seo_description: data.seo_description ?? "",
    variants: variants.map(({ inventory, position: _p, ...v }) => ({
      ...v,
      cost_price: cost.get(v.id!) ?? null,
      on_hand: inventory?.on_hand ?? 0,
      reserved: inventory?.reserved ?? 0,
      low_stock_threshold: inventory?.low_stock_threshold ?? 5,
      track_inventory: inventory?.track_inventory ?? true,
    })),
    images: (data.images as { storage_path: string; alt: string; position: number }[])
      .sort(byPos)
      .map(({ storage_path, alt }) => ({ storage_path, alt })),
    specs: (data.specs as { group_name: string; label: string; value: string; position: number }[])
      .sort(byPos)
      .map(({ group_name, label, value }) => ({ group_name, label, value })),
  } as EditableProduct;
}
