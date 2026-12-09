import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { bnDate } from "@/lib/bn";
import { formatBDT } from "@/lib/money";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { RefundActions } from "./refund-actions";
import { refundStatusLabel, refundStatusTone } from "./status";

export const metadata: Metadata = { title: "রিটার্ন ও রিফান্ড" };

export default function RefundsPage() {
  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <div>
        <h1 className="text-xl font-semibold">রিটার্ন ও রিফান্ড</h1>
        <p className="text-sm text-muted-foreground">
          অর্ডারের পাতা থেকে ফেরতের অনুরোধ যোগ করুন। গ্রাহককে টাকা পাঠানোর পর এখানে সম্পন্ন করুন।
        </p>
      </div>
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Refunds />
      </Suspense>
    </div>
  );
}

type Row = {
  id: string;
  amount: number;
  reason: string;
  status: string;
  provider_refund_id: string | null;
  created_at: string;
  processed_at: string | null;
  order: { number: string; customer_name: string; phone: string; payment_method: string } | null;
};

async function Refunds() {
  const ctx = await requirePermission("orders.read");
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("refunds")
    .select(
      "id, amount, reason, status, provider_refund_id, created_at, processed_at, order:orders(number, customer_name, phone, payment_method)",
    )
    .order("created_at", { ascending: false })
    .limit(100)
    .returns<Row[]>();
  const canRefund = can(ctx, "orders.refund");
  return (
    <ul className="divide-y rounded-lg border bg-card text-sm">
      {(data ?? []).map((r) => (
        <li key={r.id} className="space-y-2 p-4">
          <div className="flex flex-wrap items-center gap-2">
            {r.order ? (
              <Link href={`/admin/orders/${r.order.number}`} className="font-medium text-primary hover:underline">
                {r.order.number}
              </Link>
            ) : null}
            <Badge tone={refundStatusTone(r.status)}>{refundStatusLabel(r.status)}</Badge>
            <span className="text-muted-foreground">
              {r.order?.customer_name} · {r.order?.phone}
            </span>
            <span className="tabular ml-auto font-medium">{formatBDT(r.amount)}</span>
          </div>
          <p>{r.reason}</p>
          <p className="text-xs text-muted-foreground">
            অনুরোধ: {bnDate(r.created_at)}
            {r.processed_at ? `, নিষ্পত্তি: ${bnDate(r.processed_at)}` : ""}
            {r.provider_refund_id ? `, রেফারেন্স: ${r.provider_refund_id}` : ""}
          </p>
          {canRefund && (r.status === "requested" || r.status === "processing") ? <RefundActions id={r.id} /> : null}
        </li>
      ))}
      {!data?.length ? <li className="p-8 text-center text-muted-foreground">কোনো ফেরতের অনুরোধ নেই।</li> : null}
    </ul>
  );
}
