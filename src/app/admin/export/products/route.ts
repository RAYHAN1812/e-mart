import { storeFilePrefix } from "@/lib/brand/file-name";
import { csvFile, toCsv } from "@/lib/admin/csv";
import { plainTaka as taka } from "@/lib/admin/reports";
import { can } from "@/lib/auth/permissions";
import { getStaffContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Row = {
  sku: string;
  title: string;
  price: number;
  compare_at_price: number | null;
  is_active: boolean;
  product: { name: string; slug: string; status: string } | null;
  inventory: { on_hand: number; reserved: number } | null;
};

export async function GET() {
  const ctx = await getStaffContext();
  if (!can(ctx, "products.read")) return new Response("Forbidden", { status: 403 });
  const db = await createSupabaseServerClient();
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("product_variants")
      .select(
        "sku, title, price, compare_at_price, is_active, product:products(name, slug, status), inventory:inventory_levels(on_hand, reserved)",
      )
      .order("sku")
      .range(from, from + 999)
      .returns<Row[]>();
    if (error) return new Response("Export failed", { status: 500 });
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const csv = toCsv(
    ["sku", "price", "compare_at_price", "stock", "reserved", "product", "variant", "slug", "status", "active"],
    rows.map((r) => [
      r.sku,
      taka(r.price),
      taka(r.compare_at_price),
      r.inventory?.on_hand ?? 0,
      r.inventory?.reserved ?? 0,
      r.product?.name,
      r.title,
      r.product?.slug,
      r.product?.status,
      r.is_active ? "yes" : "no",
    ]),
  );
  return csvFile(`${await storeFilePrefix()}-products`, csv);
}
