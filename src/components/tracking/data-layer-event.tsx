"use client";
import { useEffect } from "react";
import { track, type TrackedItem, type TrackEvent } from "@/lib/tracking/data-layer";

/** Fires one tracking event when a server-rendered page appears (list views, order confirmation). */
export function DataLayerEvent({
  event,
  items,
  transactionId,
  value,
  shipping,
  persist,
  token,
}: {
  event: TrackEvent;
  items: TrackedItem[];
  transactionId?: string;
  value?: number;
  shipping?: number;
  persist?: boolean;
  /** The order's own secret, for the server's report of a sale. */
  token?: string;
}) {
  useEffect(() => {
    track(event, items, { transaction_id: transactionId, value, shipping, persist, token });
    // The payload is fixed for the page; fire once per mount.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return null;
}
