import type { Metadata } from "next";
import { Suspense } from "react";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { HomeButton } from "@/components/store/home-button";
import { Countdown } from "@/components/store/countdown";
import { ProductListing } from "@/components/store/product-listing";
import { listProducts } from "@/lib/catalog/queries";

export const metadata: Metadata = {
  title: "ফ্ল্যাশ সেল",
  description: "সীমিত সময় আর সীমিত স্টকের বিশেষ দাম।",
  alternates: { canonical: "/flash-sale" },
};

async function Ends() {
  const { items } = await listProducts({ flashOnly: true, perPage: 48 });
  const ends = items.map((i) => i.flash_ends_at!).sort()[0];
  return ends ? (
    <Countdown endsAt={ends} />
  ) : (
    <p className="text-sm text-muted-foreground">এখন কোনো ফ্ল্যাশ সেল চলছে না।</p>
  );
}

export default function FlashSalePage({ searchParams }: PageProps<"/flash-sale">) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs items={[{ name: "ফ্ল্যাশ সেল", href: "/flash-sale" }]} />
        <HomeButton />
      </div>
      <div className="mt-3 mb-6 flex flex-wrap items-center gap-4">
        <h1 className="font-display text-2xl font-bold sm:text-3xl">ফ্ল্যাশ সেল</h1>
        <Suspense fallback={null}>
          <Ends />
        </Suspense>
      </div>
      <ProductListing base={{ flashOnly: true }} searchParams={searchParams} basePath="/flash-sale" />
    </div>
  );
}
