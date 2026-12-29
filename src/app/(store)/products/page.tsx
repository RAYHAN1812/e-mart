import { ProductsPage, productsMetadata } from "@/components/store/products-page";

export const metadata = productsMetadata;

/** All products with a filter, an order or a later page chosen. Without one, next.config.ts opens list/products. */
export default function Page({ searchParams }: PageProps<"/products">) {
  return <ProductsPage searchParams={searchParams} />;
}
