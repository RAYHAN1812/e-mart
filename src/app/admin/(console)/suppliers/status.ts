import type { BadgeTone } from "@/components/ui/badge";

const labels: Record<string, string> = {
  draft: "খসড়া",
  ordered: "অর্ডার দেওয়া",
  partially_received: "আংশিক এসেছে",
  received: "মাল এসেছে",
  cancelled: "বাতিল",
};
export const poStatusLabel = (s: string) => labels[s] ?? s;
export const poStatusTone = (s: string): BadgeTone =>
  s === "received" ? "success" : s === "cancelled" ? "neutral" : "warning";
