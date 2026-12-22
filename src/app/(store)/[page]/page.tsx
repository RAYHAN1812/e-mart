import { bnDate } from "@/lib/bn";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Blocks } from "@/components/content/blocks";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrand } from "@/lib/brand/get-brand";
import { getDeliveryZones } from "@/lib/catalog/queries";
import { parseBlocks } from "@/lib/content/blocks";
import { defaultPage, pageTitles } from "@/lib/content/default-pages";
import { getPage } from "@/lib/content/queries";

/** Static and policy pages. Unknown slugs 404 in Content, so this route never shadows other URLs. */
export function generateStaticParams() {
  // The proxy sends every missing address to "__not-found". Built ahead of time, because the first visitor after a deploy
  // would otherwise be sent the page before its 404 status is known.
  return [...Object.keys(pageTitles), "__not-found"].map((page) => ({ page }));
}

export async function generateMetadata({ params }: PageProps<"/[page]">): Promise<Metadata> {
  const { page } = await params;
  // Unknown addresses end up here as the not-found page: nothing to look up for them.
  if (!pageTitles[page]) return {};
  const stored = await getPage(page);
  return {
    title: stored?.seo_title ?? stored?.title ?? pageTitles[page],
    description: stored?.seo_description ?? undefined,
    alternates: { canonical: `/${page}` },
  };
}

export default function ContentPage({ params }: PageProps<"/[page]">) {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Suspense
        fallback={
          <div className="min-h-dvh">
            <Skeleton className="h-80" />
          </div>
        }
      >
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/[page]">, "params">) {
  const { page } = await params;
  if (!pageTitles[page]) notFound();
  const [stored, brand, zones] = await Promise.all([getPage(page), getBrand(), getDeliveryZones()]);
  const blocks = parseBlocks(stored?.body);
  const isTemplate = blocks.length === 0;
  return (
    <article>
      <h1 className="font-display text-3xl font-bold sm:text-4xl">
        {isTemplate ? pageTitles[page] : (stored?.title ?? pageTitles[page])}
      </h1>
      {stored && !isTemplate ? (
        <p className="mt-2 text-sm text-muted-foreground">Last updated {bnDate(stored.updated_at)}</p>
      ) : null}
      <div className="mt-8">
        <Blocks blocks={isTemplate ? defaultPage(page, brand, zones) : blocks} />
      </div>
    </article>
  );
}
