import { ProductsPage, productsMetadata } from "@/components/store/products-page";

export const metadata = productsMetadata;

/** The plain list of all products, saved whole. Shoppers see the address /products: next.config.ts sends it here. */
export default function Page() {
  return <ProductsPage />;
}
