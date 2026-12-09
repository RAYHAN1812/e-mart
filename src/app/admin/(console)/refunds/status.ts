import type { BadgeTone } from "@/components/ui/badge";

const labels: Record<string, string> = {
  requested: "অনুরোধ করা হয়েছে",
  processing: "প্রক্রিয়াধীন",
  completed: "ফেরত দেওয়া হয়েছে",
  failed: "বাতিল",
};
export const refundStatusLabel = (s: string) => labels[s] ?? s;
export const refundStatusTone = (s: string): BadgeTone =>
  s === "completed" ? "success" : s === "failed" ? "neutral" : "warning";
