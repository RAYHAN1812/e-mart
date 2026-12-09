import { Badge } from "@/components/ui/badge";
import { orderStatusLabel, orderStatusTone, type OrderStatus } from "@/lib/order-status";

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge tone={orderStatusTone[status]}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden="true" />
      {orderStatusLabel[status]}
    </Badge>
  );
}
