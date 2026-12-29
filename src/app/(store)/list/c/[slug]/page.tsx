import { CategoryPage } from "@/components/store/category-page";

export {
  categoryMetadata as generateMetadata,
  categoryParams as generateStaticParams,
} from "@/components/store/category-page";

/** The plain category page, saved whole. Shoppers see the address /c/slug: next.config.ts sends it here. */
export default function Page({ params }: PageProps<"/list/c/[slug]">) {
  return <CategoryPage params={params} />;
}
