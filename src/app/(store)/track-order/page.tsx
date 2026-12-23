import { SiteText } from "@/components/site-text";
import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { TrackForm } from "./track-form";

export const metadata: Metadata = {
  title: "Track your order",
  description: "Check the status of your order with your order number and mobile number.",
};

export default function TrackOrderPage({ searchParams }: PageProps<"/track-order">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <SiteText slot="track.heading" as="h1" className="mb-6 block font-display text-3xl font-medium" />
      {/* Not the form itself: it would be replaced a moment later and take what the shopper typed with it. */}
      <Suspense fallback={<Skeleton className="h-64 max-w-[360px] rounded-xl" />}>
        <WithNumber searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WithNumber({ searchParams }: Pick<PageProps<"/track-order">, "searchParams">) {
  const n = (await searchParams).order;
  return <TrackForm initialNumber={typeof n === "string" ? n.slice(0, 32) : ""} />;
}
