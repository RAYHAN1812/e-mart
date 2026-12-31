"use client";
import { useEffect } from "react";
import { track, type TrackedCustomer, type TrackedItem, type TrackEvent } from "@/lib/tracking/data-layer";

/** Fires one tracking event when a server-rendered page appears (list views, order confirmation). */
export function DataLayerEvent({
  event,
  items,
  transactionId,
  value,
  shipping,
  coupon,
  persist,
  token,
  customer,
  list,
}: {
  event: TrackEvent;
  items: TrackedItem[];
  transactionId?: string;
  value?: number;
  shipping?: number;
  coupon?: string;
  persist?: boolean;
  /** The order's own secret, for the server's report of a sale. */
  token?: string;
  /** Purchases only. */
  customer?: TrackedCustomer | null;
  /** view_item_list only. */
  list?: { id: string; name: string };
}) {
  useEffect(() => {
    track(event, items, { transaction_id: transactionId, value, shipping, coupon, persist, token, customer, list });
    // The payload is fixed for the page; fire once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
