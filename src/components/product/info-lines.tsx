/** Optional status and estimated-delivery lines under the product name. A blank line renders nothing, not even its label. */
export function ProductInfoLines({
  statusLine,
  estimatedDeliveryLine,
}: {
  statusLine?: string | null;
  estimatedDeliveryLine?: string | null;
}) {
  const status = statusLine?.trim();
  const delivery = estimatedDeliveryLine?.trim();
  if (!status && !delivery) return null;
  return (
    <ul lang="bn" className="mt-2 w-full basis-full space-y-0.5 text-sm text-muted-foreground">
      {status ? <li>বর্তমান অবস্থা: {status}</li> : null}
      {delivery ? <li>আনুমানিক ডেলিভারি: {delivery}</li> : null}
    </ul>
  );
}
