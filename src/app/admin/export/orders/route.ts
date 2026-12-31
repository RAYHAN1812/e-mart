import { storeFilePrefix } from "@/lib/brand/file-name";
import { csvFile, csvLines, toCsv } from "@/lib/admin/csv";
import { recordExport } from "@/lib/admin/export-log";
import { periodText, plainTaka as taka, readPeriod, shiftDay } from "@/lib/admin/reports";
import { can } from "@/lib/auth/permissions";
import { getStaffContext } from "@/lib/auth/session";
import { noteProblem } from "@/lib/monitor";
import { createSupabaseServerClient } from "@/lib/supabase/server";

type Row = {
  id: string;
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

const PART = 1000;
const midnight = (day: string) => `${day}T00:00:00+06:00`;

/**
 * The order list for a period (?range=, or ?from=&to=), newest first. It holds names, phones and addresses, so it needs
 * the right to see orders and reports, and each download is written in the audit log before the first row leaves.
 * The file is sent in parts: any number of orders fits, and a failure halfway breaks the download instead of
 * quietly leaving orders out.
 */
export async function GET(req: Request) {
  const ctx = await getStaffContext();
  if (!ctx || !can(ctx, "orders.read") || !can(ctx, "reports.read")) return new Response("Forbidden", { status: 403 });
  const period = readPeriod(Object.fromEntries(new URL(req.url).searchParams));
  const db = await createSupabaseServerClient();
  const start = midnight(period.from);
  const end = midnight(shiftDay(period.to, 1));

  const { count, error } = await db
    .from("orders")
    .select("id", { count: "exact", head: true })
    .gte("placed_at", start)
    .lt("placed_at", end);
  if (error) {
    void noteProblem("page", "order download", error);
    return new Response("The orders couldn't be read. Try again.", { status: 503 });
  }
  if (!(await recordExport(ctx.userId, periodText(period), count ?? 0)))
    return new Response("The download couldn't be written in the audit log, so it wasn't started. Try again.", {
      status: 503,
    });

  let last: Row | undefined;
  const nextPart = async () => {
    let q = db
      .from("orders")
      .select(
        "id, number, placed_at, status, payment_method, payment_status, customer_name, phone, district, area, address_line, subtotal, discount_total, delivery_fee, grand_total, coupon_code, attribution",
      )
      .gte("placed_at", start)
      .lt("placed_at", end)
      .order("placed_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(PART);
    // Continue behind the last order sent, so orders that arrive meanwhile can't shift the pages.
    if (last) q = q.or(`placed_at.lt."${last.placed_at}",and(placed_at.eq."${last.placed_at}",id.lt.${last.id})`);
    const { data } = await q.returns<Row[]>().throwOnError();
    last = data.at(-1);
    return data;
  };

  const text = new TextEncoder();
  const file = new ReadableStream<Uint8Array>({
    start(out) {
      out.enqueue(
        text.encode(
          toCsv(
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
            [],
          ),
        ),
      );
    },
    async pull(out) {
      try {
        const rows = await nextPart();
        if (rows.length)
          out.enqueue(
            text.encode(
              csvLines(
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
              ),
            ),
          );
        if (rows.length < PART) out.close();
      } catch (e) {
        void noteProblem("page", "order download", e);
        out.error(e);
      }
    },
  });
  return csvFile(`${await storeFilePrefix()}-orders-${period.from}-to-${period.to}`, file);
}
