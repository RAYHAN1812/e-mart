import type { BadgeTone } from "@/components/ui/badge";

const labels: Record<string, string> = {
  requested: "Requested",
  processing: "Processing",
  completed: "Refunded",
  failed: "Failed",
};
export const refundStatusLabel = (s: string) => labels[s] ?? s;
export const refundStatusTone = (s: string): BadgeTone =>
  s === "completed" ? "success" : s === "failed" ? "neutral" : "warning";
