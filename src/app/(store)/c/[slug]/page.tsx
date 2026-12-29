import { CategoryPage } from "@/components/store/category-page";

export {
  categoryMetadata as generateMetadata,
  categoryParams as generateStaticParams,
} from "@/components/store/category-page";

/** A category with a filter, an order or a later page chosen. Without one, next.config.ts opens list/c/[slug]. */
export default function Page({ params, searchParams }: PageProps<"/c/[slug]">) {
  return <CategoryPage params={params} searchParams={searchParams} />;
}
