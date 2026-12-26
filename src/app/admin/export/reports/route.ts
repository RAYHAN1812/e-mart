import { storeFilePrefix } from "@/lib/brand/file-name";
import { csvFile, toCsv } from "@/lib/admin/csv";
import {
  needsUpdate,
  plainTaka as taka,
  readPeriod,
  type ReportProduct,
  type ReportProducts,
  type ReportSummary,
} from "@/lib/admin/reports";
import { can } from "@/lib/auth/permissions";
import { getStaffContext } from "@/lib/auth/session";
import { courierName, GROUP_LABEL, GROUP_ORDER, summariseCouriers, type CourierRow } from "@/lib/couriers/stats";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const PART = 1000;

/** The figures of the Reports page as a CSV file: ?what=days, products or couriers, with the same period. No customer data. */
export async function GET(req: Request) {
  const ctx = await getStaffContext();
  if (!can(ctx, "reports.read")) return new Response("Forbidden", { status: 403 });
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const period = readPeriod(q);
  const dates = { p_from: period.from, p_to: period.to };
  const db = await createSupabaseServerClient();
  const failed = (error: { code?: string }) =>
    new Response(needsUpdate(error) ? "Reports need the latest database update." : "The report failed. Try again.", {
      status: 503,
    });
  const name = `${await storeFilePrefix()}-${q.what}-${period.from}-to-${period.to}`;

  if (q.what === "days") {
    const { data, error } = await db.rpc("report_summary", dates);
    if (error) return failed(error);
    return csvFile(
      name,
      toCsv(
        ["day", "orders", "sales", "delivered_value"],
        (data as ReportSummary).days.map((d) => [d.day, d.orders, taka(d.sales), taka(d.delivered)]),
      ),
    );
  }

  if (q.what === "products") {
    const rows: ReportProduct[] = [];
    for (;;) {
      const { data, error } = await db.rpc("report_products", { ...dates, p_limit: PART, p_offset: rows.length });
      if (error) return failed(error);
      const part = data as ReportProducts;
      rows.push(...part.rows);
      if (part.rows.length < PART) break;
    }
    return csvFile(
      name,
      toCsv(
        ["product", "status", "orders", "sold", "sales", "delivered", "revenue", "cancelled", "returned"],
        rows.map((p) => [
          p.name,
          p.status,
          p.orders,
          p.pieces,
          taka(p.sales),
          p.delivered,
          taka(p.revenue),
          p.cancelled,
          p.returned,
        ]),
      ),
    );
  }

  if (q.what === "couriers") {
    const { data, error } = await db.rpc("report_couriers", dates);
    if (error) return failed(error);
    return csvFile(
      name,
      toCsv(
        [
          "courier",
          "parcels",
          ...GROUP_ORDER.map((g) => GROUP_LABEL[g].toLowerCase()),
          "delivered_percent",
          "average_hours",
          "cash_to_collect",
        ],
        summariseCouriers(data as CourierRow[]).couriers.map((c) => [
          courierName(c.courier),
          c.total,
          ...GROUP_ORDER.map((g) => c.counts[g]),
          c.successRate,
          c.deliveryHours === null ? null : Math.round(c.deliveryHours * 10) / 10,
          taka(c.codValue),
        ]),
      ),
    );
  }
  return new Response("Unknown report", { status: 404 });
}
