import type { Metadata } from "next";
import Link from "next/link";
import { SiteText } from "@/components/site-text";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { HomeButton } from "@/components/store/home-button";
import { getCategories } from "@/lib/catalog/queries";

export const metadata: Metadata = { title: "All categories", alternates: { canonical: "/categories" } };

export default async function CategoriesPage() {
  const categories = await getCategories();
  const roots = categories.filter((c) => !c.parent_id);
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Breadcrumbs items={[{ name: "All categories", href: "/categories" }]} />
        <HomeButton />
      </div>
      <SiteText
        slot="categories.heading"
        as="h1"
        className="mt-3 mb-8 font-display text-4xl font-medium tracking-[-0.02em]"
      />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {roots.map((root) => (
          <li key={root.id} className="rounded-xl bg-surface p-5">
            <Link href={`/c/${root.slug}`} className="font-display text-xl font-medium hover:text-primary">
              {root.name}
            </Link>
            <ul className="mt-3 space-y-1.5 text-sm">
              {categories
                .filter((c) => c.parent_id === root.id)
                .map((c) => (
                  <li key={c.id}>
                    <Link href={`/c/${c.slug}`} className="text-muted-foreground hover:text-foreground">
                      {c.name}
                    </Link>
                  </li>
                ))}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
