import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { notFound } from "next/navigation";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { HomeButton } from "@/components/store/home-button";
import { ProductListing } from "@/components/store/product-listing";
import { HeroSlider } from "@/components/store/hero-slider";
import { categoryTrail, descendantIds, getCategories } from "@/lib/catalog/queries";
import { getBanners } from "@/lib/content/queries";
import { slidesOf } from "@/lib/content/slides";

type Props = Pick<PageProps<"/c/[slug]">, "params"> & Partial<Pick<PageProps<"/c/[slug]">, "searchParams">>;

export async function categoryParams() {
  const categories = await getCategories();
  return categories.length ? categories.map((c) => ({ slug: c.slug })) : [{ slug: "__none" }];
}

export async function categoryMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { slug } = await params;
  const category = (await getCategories()).find((c) => c.slug === slug);
  if (!category) return {};
  return {
    title: category.seo_title ?? category.name,
    description:
      category.seo_description ??
      category.description ??
      `Shop ${category.name} online with delivery across Bangladesh.`,
    alternates: { canonical: `/c/${category.slug}` },
  };
}

/** Without `searchParams` it is the page that is saved whole: src/app/(store)/list. */
export function CategoryPage({ params, searchParams }: Props) {
  return (
    <Suspense
      fallback={
        <div className="mx-auto min-h-dvh max-w-[1440px] px-4 py-6 sm:px-6">
          <Skeleton className="h-4 w-48" />
          <Skeleton className="mt-4 h-10 w-72" />
        </div>
      }
    >
      <CategoryContent params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CategoryContent({ params, searchParams }: Props) {
  const { slug } = await params;
  const categories = await getCategories();
  const category = categories.find((c) => c.slug === slug);
  if (!category) notFound();
  const trail = categoryTrail(categories, category.id);
  const children = categories.filter((c) => c.parent_id === category.id);
  // For every category, or for this one or one above it.
  const banners = (await getBanners("category")).filter(
    (b) => !b.category_id || trail.some((c) => c.id === b.category_id),
  );
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs items={trail.map((c) => ({ name: c.name, href: `/c/${c.slug}` }))} />
        <HomeButton />
      </div>
      {banners.length ? <HeroSlider slides={await slidesOf(banners)} slim className="mt-3 rounded-lg" /> : null}
      <h1 className="mt-3 font-display text-4xl font-medium tracking-[-0.02em]">{category.name}</h1>
      {category.description ? <p className="mt-2 max-w-2xl text-muted-foreground">{category.description}</p> : null}
      {children.length ? (
        <nav aria-label="Subcategories" className="mt-5 flex flex-wrap gap-2">
          {children.map((c) => (
            <Link
              key={c.id}
              href={`/c/${c.slug}`}
              className="rounded-full border px-4 py-1.5 text-sm hover:border-primary hover:text-primary"
            >
              {c.name}
            </Link>
          ))}
        </nav>
      ) : null}
      <div className="mt-8">
        <ProductListing
          base={{ categoryIds: descendantIds(categories, category.id) }}
          searchParams={searchParams}
          basePath={`/c/${category.slug}`}
        />
      </div>
    </div>
  );
}
