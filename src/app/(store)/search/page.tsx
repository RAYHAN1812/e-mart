import type { Metadata } from "next";
import { Suspense } from "react";
import { ProductListing } from "@/components/store/product-listing";
import { SearchBox } from "@/components/store/search-box";

export const metadata: Metadata = { title: "খুঁজুন", robots: { index: false, follow: true } };

async function Heading({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { q } = await searchParams;
  const term = typeof q === "string" ? q.trim() : "";
  return (
    <h1 className="font-display text-3xl font-medium tracking-[-0.02em] sm:text-4xl">
      {term ? <>“{term}” এর ফলাফল</> : "খুঁজুন"}
    </h1>
  );
}

export default function SearchPage({ searchParams }: PageProps<"/search">) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <Suspense fallback={<h1 className="font-display text-4xl">খুঁজুন</h1>}>
        <Heading searchParams={searchParams} />
      </Suspense>
      <SearchBox className="mt-5 mb-8 max-w-xl md:hidden" label="আবার খুঁজুন" />
      <ProductListing base={{}} searchParams={searchParams} basePath="/search" />
    </div>
  );
}
