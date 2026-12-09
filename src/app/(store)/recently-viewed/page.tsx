import type { Metadata } from "next";
import { RecentGrid } from "@/components/store/saved-lists";

export const metadata: Metadata = { title: "সম্প্রতি দেখা পণ্য", robots: { index: false } };

export default function RecentPage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <h1 className="mb-4 font-display text-3xl font-medium">Recently viewed</h1>
      <RecentGrid />
    </div>
  );
}
