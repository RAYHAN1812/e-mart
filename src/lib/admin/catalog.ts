import { cleanStyles, type TextStyles } from "@/lib/catalog/text-style";
import "server-only";
import { z } from "zod";
import { nextSku } from "@/lib/admin/sku";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export const productStatuses = ["draft", "active", "archived"] as const;
export const productStatusLabel = { draft: "Draft", active: "Active", archived: "Archived" } as const;

const filters = z.object({
  q: z.string().trim().max(80).optional().catch(undefined),
  status: z.enum(productStatuses).optional().catch(undefined),
  category: z.string().uuid().optional().catch(undefined),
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
  image_path: string | null;
  /** SKU of the default package. */
  sku: string;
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
  const { data, count } = await q.throwOnError();
  const rows = data as Omit<AdminProductRow, "sku">[];
  const { data: skus } = rows.length
    ? await db
        .from("product_variants")
        .select("product_id, sku")
        .eq("is_default", true)
        .in(
          "product_id",
          rows.map((r) => r.id),
        )
        .throwOnError()
    : { data: [] };
  const sku = new Map(skus.map((v) => [v.product_id as string, v.sku as string]));
  return { rows: rows.map((r): AdminProductRow => ({ ...r, sku: sku.get(r.id) ?? "" })), total: count ?? 0 };
}

/** The SKU a new product gets unless staff write another one. Looks at the newest 1,000 packages, archived ones included. */
export async function getNextSku(): Promise<string> {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("product_variants")
    .select("sku")
    .order("created_at", { ascending: false })
    .limit(1000)
    .throwOnError();
  return nextSku(data.map((v) => v.sku as string));
}

export type Option = { id: string; name: string; depth?: number };

export async function getCategoryOptions(): Promise<Option[]> {
  const db = await createSupabaseServerClient();
  // These lists fill forms: an empty one after a failed read would empty the field in the next save.
  const { data } = await db
    .from("categories")
    .select("id, name, parent_id, position")
    .order("position")
    .order("name")
    .throwOnError();
  const rows = data as { id: string; name: string; parent_id: string | null }[];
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
  const { data } = await db.from("brands").select("id, name").order("name").throwOnError();
  return data as Option[];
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
  initial_stock?: number;
  /** What is in the shop, and how much of it open orders hold. */
  on_hand?: number;
  reserved?: number;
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
  images: {
    id: string;
    storage_path: string;
    alt: string;
    caption: string;
    description: string;
    width: number | null;
    height: number | null;
  }[];
  specs: { group_name: string; label: string; value: string }[];
};

export async function getProductForEdit(id: string): Promise<EditableProduct | null> {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("products")
    .select(
      `id, name, slug, category_id, brand_id, short_description, description, status, is_featured, package_select, text_style, status_line, estimated_delivery_line, warranty, delivery_note, extra_delivery_fee, delivery_fee_inside, delivery_fee_outside, free_delivery_min_qty, seo_title, seo_description,
      variants:product_variants(id, sku, title, options, price, compare_at_price, is_default, is_active, position, inventory:inventory_levels(on_hand, reserved, low_stock_threshold, track_inventory)),
      images:product_images(id, storage_path, alt, caption, description, width, height, position), specs:product_specs(group_name, label, value, position)`,
    )
    .eq("id", id)
    .maybeSingle()
    .throwOnError();
  if (!data) return null;
  type V = Omit<EditableVariant, "cost_price" | "low_stock_threshold" | "track_inventory" | "on_hand" | "reserved"> & {
    position: number;
    inventory: { on_hand: number; reserved: number; low_stock_threshold: number; track_inventory: boolean } | null;
  };
  const variants = (data.variants as unknown as V[]).filter((v) => v.is_active).sort((a, b) => a.position - b.position);
  const { data: costs } = await db.rpc("variant_costs", { p_variant_ids: variants.map((v) => v.id) }).throwOnError();
  const cost = new Map(
    ((costs ?? []) as { variant_id: string; cost_price: number | null }[]).map((c) => [c.variant_id, c.cost_price]),
  );
  const byPos = <T extends { position: number }>(a: T, b: T) => a.position - b.position;
  return {
    ...data,
    text_style: cleanStyles(data.text_style),
    status_line: data.status_line ?? "",
    estimated_delivery_line: data.estimated_delivery_line ?? "",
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
      low_stock_threshold: inventory?.low_stock_threshold ?? 5,
      track_inventory: inventory?.track_inventory ?? true,
      on_hand: inventory?.on_hand ?? 0,
      reserved: inventory?.reserved ?? 0,
    })),
    images: (data.images as (EditableProduct["images"][number] & { position: number })[])
      .sort(byPos)
      .map(({ position: _p, ...i }) => ({ ...i, caption: i.caption ?? "", description: i.description ?? "" })),
    specs: (data.specs as { group_name: string; label: string; value: string; position: number }[])
      .sort(byPos)
      .map(({ group_name, label, value }) => ({ group_name, label, value })),
  } as EditableProduct;
}
