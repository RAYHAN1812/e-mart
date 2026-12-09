import type { Metadata } from "next";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductListing } from "@/components/store/product-listing";

export const metadata: Metadata = {
  title: "All products",
  description: "Browse every product, with filters for price, brand, rating and availability.",
  alternates: { canonical: "/products" },
};

export default function ProductsPage({ searchParams }: PageProps<"/products">) {
  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Breadcrumbs items={[{ name: "All products", href: "/products" }]} />
      <h1 className="mt-3 mb-8 font-display text-4xl font-medium tracking-[-0.02em]">All products</h1>
      <ProductListing base={{}} searchParams={searchParams} basePath="/products" />
    </div>
  );
}
