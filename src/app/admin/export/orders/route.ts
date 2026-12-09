import { toCsv } from "@/lib/admin/csv";
import { can } from "@/lib/auth/permissions";
import { getStaffContext } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Row = {
  number: string;
  placed_at: string;
  status: string;
  payment_method: string;
  payment_status: string;
  customer_name: string;
  phone: string;
  district: string;
  area: string | null;
  address_line: string;
  subtotal: number;
  discount_total: number;
  delivery_fee: number;
  grand_total: number;
  coupon_code: string | null;
  attribution: Record<string, string> | null;
};

export async function GET(req: Request) {
  const ctx = await getStaffContext();
  if (!can(ctx, "orders.read")) return new Response("Forbidden", { status: 403 });
  const days = Math.min(Math.max(Number(new URL(req.url).searchParams.get("days")) || 90, 1), 366);
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const db = await createSupabaseServerClient();
  const rows: Row[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("orders")
      .select(
        "number, placed_at, status, payment_method, payment_status, customer_name, phone, district, area, address_line, subtotal, discount_total, delivery_fee, grand_total, coupon_code, attribution",
      )
      .gte("placed_at", since)
      .order("placed_at", { ascending: false })
      .range(from, from + 999)
      .returns<Row[]>();
    if (error) return new Response("Export failed", { status: 500 });
    rows.push(...data);
    if (data.length < 1000 || rows.length >= 20000) break;
  }
  const taka = (p: number) => (p / 100).toFixed(2).replace(/\.00$/, "");
  const csv = toCsv(
    [
      "number",
      "placed_at",
      "status",
      "payment_method",
      "payment_status",
      "customer",
      "phone",
      "district",
      "area",
      "address",
      "subtotal",
      "discount",
      "delivery",
      "total",
      "coupon",
      "utm_source",
      "utm_campaign",
      "source",
    ],
    rows.map((r) => [
      r.number,
      new Date(r.placed_at).toLocaleString("en-GB", { timeZone: "Asia/Dhaka" }),
      r.status,
      r.payment_method,
      r.payment_status,
      r.customer_name,
      r.phone,
      r.district,
      r.area,
      r.address_line,
      taka(r.subtotal),
      taka(r.discount_total),
      taka(r.delivery_fee),
      taka(r.grand_total),
      r.coupon_code,
      r.attribution?.utm_source,
      r.attribution?.utm_campaign,
      r.attribution?.source,
    ]),
  );
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="sadid-mart-orders-${days}d.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
