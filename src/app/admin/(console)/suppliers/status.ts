import type { BadgeTone } from "@/components/ui/badge";

const labels: Record<string, string> = {
  draft: "Draft",
  ordered: "Ordered",
  partially_received: "Partially received",
  received: "Received",
  cancelled: "Cancelled",
};
export const poStatusLabel = (s: string) => labels[s] ?? s;
export const poStatusTone = (s: string): BadgeTone =>
  s === "received" ? "success" : s === "cancelled" ? "neutral" : "warning";
