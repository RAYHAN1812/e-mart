import type { Metadata } from "next";
import { SiteText } from "@/components/site-text";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { HomeButton } from "@/components/store/home-button";
import { ProductListing } from "@/components/store/product-listing";

export const productsMetadata: Metadata = {
  title: "All products",
  description: "Browse every product, with filters for price, brand, rating and availability.",
  alternates: { canonical: "/products" },
};

/** Without `searchParams` it is the page that is saved whole: src/app/(store)/list. */
export function ProductsPage({ searchParams }: Partial<Pick<PageProps<"/products">, "searchParams">>) {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs items={[{ name: "All products", href: "/products" }]} />
        <HomeButton />
      </div>
      <SiteText
        slot="products.heading"
        as="h1"
        className="mt-3 mb-8 font-display text-4xl font-medium tracking-[-0.02em]"
      />
      <ProductListing base={{}} searchParams={searchParams} basePath="/products" customLook />
    </div>
  );
}
