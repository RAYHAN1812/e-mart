import type { Metadata } from "next";
import { SiteText } from "@/components/site-text";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { HomeButton } from "@/components/store/home-button";
import { ProductListing } from "@/components/store/product-listing";

export const metadata: Metadata = {
  title: "Today's offers",
  description: "Every product on sale, biggest discounts first. Filter by price, brand and discount.",
  alternates: { canonical: "/offers" },
};

export default function OffersPage({ searchParams }: PageProps<"/offers">) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs items={[{ name: "Today's offers", href: "/offers" }]} />
        <HomeButton />
      </div>
      <SiteText slot="offers.heading" as="h1" className="mt-3 mb-2 font-display text-2xl font-bold sm:text-3xl" />
      <p className="mb-6 text-sm text-muted-foreground">Every product on sale. Prices and stock update in real time.</p>
      <ProductListing base={{ onSale: true }} defaultSort="discount" searchParams={searchParams} basePath="/offers" />
    </div>
  );
}
