import { displayOrderNumber } from "@/lib/order-number";
import type { Metadata } from "next";
import Link from "next/link";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { Button } from "@/components/ui/button";
import { getMyOrders, requireCustomer } from "@/lib/account/queries";
import { formatBDT } from "@/lib/money";

export const metadata: Metadata = { title: "My orders" };

export default async function OrdersPage() {
  await requireCustomer("/account");
  const orders = await getMyOrders();
  return (
    <section>
      <h2 className="mb-4 text-lg font-medium">Orders</h2>
      {orders.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <p className="text-muted-foreground">Orders you place while signed in will show here.</p>
          <Button asChild className="mt-4">
            <Link href="/products">Start shopping</Link>
          </Button>
        </div>
      ) : (
        <ul className="divide-y rounded-xl border">
          {orders.map((o) => (
            <li key={o.id}>
              <Link
                href={`/account/orders/${o.number}`}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-surface"
              >
                <div>
                  <p className="font-medium">{displayOrderNumber(o.number)}</p>
                  <p className="text-sm text-muted-foreground">
                    {new Date(o.placed_at).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      timeZone: "Asia/Dhaka",
                    })}
                    , {o.item_count} {o.item_count === 1 ? "item" : "items"}
                  </p>
                </div>
                <div className="flex items-center gap-4">
                  <OrderStatusBadge status={o.status} />
                  <span className="tabular font-medium">{formatBDT(o.grand_total)}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
