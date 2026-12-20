import Link from "next/link";
import { bnDate } from "@/lib/bn";
import { displayOrderNumber } from "@/lib/order-number";
import type { PhoneHistory } from "@/lib/admin/phone-history";

/** Internal customer history (never shown to customers): order outcomes and every past cancellation with its reason. */
export function PhoneHistoryCard({ h }: { h: PhoneHistory }) {
  const s = h.orders.byStatus;
  return (
    <div className="space-y-3 text-sm">
      <p className="flex flex-wrap gap-x-4 gap-y-1">
        <span>
          Orders: <strong>{h.orders.total}</strong>
        </span>
        <span>
          Delivered: <strong>{s.delivered ?? 0}</strong>
        </span>
        <span>
          Cancelled: <strong className={(s.cancelled ?? 0) > 0 ? "text-destructive" : ""}>{s.cancelled ?? 0}</strong>
        </span>
        <span>
          Returned: <strong>{s.returned ?? 0}</strong>
        </span>
      </p>
      {h.cancellations.length ? (
        <ul className="divide-y rounded-md border">
          {h.cancellations.map((c) => (
            <li key={c.id} className="space-y-0.5 px-3 py-2">
              <p className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/admin/orders/${encodeURIComponent(c.order_number)}`}
                  className="font-medium text-primary hover:underline"
                >
                  {displayOrderNumber(c.order_number)}
                </Link>
                <span className="text-xs text-muted-foreground">{bnDate(c.cancelled_at)}</span>
              </p>
              <p className="text-muted-foreground">{c.reason || "No reason written"}</p>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground">No cancelled orders for this number.</p>
      )}
    </div>
  );
}
