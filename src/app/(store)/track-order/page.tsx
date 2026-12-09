import type { Metadata } from "next";
import { Suspense } from "react";
import { TrackForm } from "./track-form";

export const metadata: Metadata = {
  title: "অর্ডার ট্র্যাক করুন",
  description: "অর্ডার নম্বর ও মোবাইল নম্বর দিয়ে আপনার অর্ডারের অবস্থা দেখুন।",
};

export default function TrackOrderPage({ searchParams }: PageProps<"/track-order">) {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
      <h1 className="mb-6 font-display text-3xl font-medium">Track your order</h1>
      <Suspense fallback={<TrackForm />}>
        <WithNumber searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function WithNumber({ searchParams }: Pick<PageProps<"/track-order">, "searchParams">) {
  const n = (await searchParams).order;
  return <TrackForm initialNumber={typeof n === "string" ? n.slice(0, 32) : ""} />;
}
