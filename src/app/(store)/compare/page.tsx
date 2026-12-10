import type { Metadata } from "next";
import { CompareTable } from "@/components/store/compare-table";

export const metadata: Metadata = { title: "Compare products", robots: { index: false } };

export default function ComparePage() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6">
      <h1 className="mb-6 font-display text-3xl font-medium">Compare products</h1>
      <CompareTable />
    </div>
  );
}
