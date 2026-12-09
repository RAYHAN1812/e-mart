import { Badge } from "@/components/ui/badge";
import { can, type StaffContext } from "@/lib/auth/permissions";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RefundRequestForm } from "./refund-actions";
import { refundStatusLabel, refundStatusTone } from "./status";

/** Refunds for one order, with a request form for staff who can refund. */
export async function OrderRefunds({ ctx, orderId, total }: { ctx: StaffContext; orderId: string; total: number }) {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("refunds")
    .select("id, amount, reason, status")
    .eq("order_id", orderId)
    .order("created_at");
  const rows = data ?? [];
  const committed = rows.filter((r) => r.status !== "failed").reduce((s, r) => s + Number(r.amount), 0);
  const canRefund = can(ctx, "orders.refund");
  if (!rows.length && !canRefund) return null;
  return (
    <section className="rounded-lg border bg-card p-4 text-sm">
      <h2 className="mb-2 font-medium">রিটার্ন ও রিফান্ড</h2>
      <ul className="mb-3 space-y-1">
        {rows.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-2">
            <span className="tabular font-medium">{formatBDT(Number(r.amount))}</span>
            <Badge tone={refundStatusTone(r.status)}>{refundStatusLabel(r.status)}</Badge>
            <span className="text-muted-foreground">{r.reason}</span>
          </li>
        ))}
      </ul>
      {canRefund && committed < total ? <RefundRequestForm orderId={orderId} max={total - committed} /> : null}
    </section>
  );
}
