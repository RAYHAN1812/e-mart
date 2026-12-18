import { styleCss } from "@/lib/catalog/text-style";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import { Zap } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { Countdown } from "@/components/store/countdown";
import { BoughtTogether } from "@/components/product/bought-together";
import { ProductGallery } from "@/components/product/gallery";
import { ProductTabs } from "@/components/product/product-tabs";
import { ContactButtons, ContactFloat } from "@/components/product/contact-buttons";
import { PurchasePanel } from "@/components/product/purchase-panel";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductRail } from "@/components/store/product-grid";
import { SectionHeading } from "@/components/store/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrand } from "@/lib/brand/get-brand";
import {
  categoryTrail,
  getBoughtTogether,
  getCategories,
  getProductBySlug,
  getRelatedProducts,
  listProducts,
} from "@/lib/catalog/queries";
import { publicEnv } from "@/lib/env";
import { mediaUrl } from "@/lib/media";

export async function generateStaticParams() {
  const { items } = await listProducts({ sort: "best", perPage: 48 });
  return items.length ? items.map((p) => ({ slug: p.slug })) : [{ slug: "__none" }];
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return { title: "Product not found" };
  const image = mediaUrl(p.images[0]?.storage_path);
  const description =
    p.seo_description ?? p.short_description ?? `Buy ${p.name} online in Bangladesh with cash on delivery.`;
  return {
    title: p.seo_title ?? p.name,
    description,
    alternates: { canonical: `/product/${p.slug}` },
    openGraph: {
      title: p.name,
      description,
      type: "website",
      images: image ? [{ url: image, alt: p.images[0]?.alt || p.name }] : undefined,
    },
  };
}

export default function ProductPage({ params }: PageProps<"/product/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto grid max-w-[1440px] gap-10 px-4 py-6 sm:px-6 lg:grid-cols-2">
      <Skeleton className="aspect-square rounded-xl" />
      <div className="space-y-4">
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}

async function ProductContent({ params }: Pick<PageProps<"/product/[slug]">, "params">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const [brand, categories, related, together] = await Promise.all([
    getBrand(),
    getCategories(),
    getRelatedProducts(product.id, product.category.id),
    getBoughtTogether(product.id),
  ]);
  const trail = categoryTrail(categories, product.category.id);
  const images = product.images
    .map((i) => ({ url: mediaUrl(i.storage_path)!, alt: i.alt || product.name }))
    .filter((i) => i.url);
  const groups = [...new Set(product.specs.map((s) => s.group_name))];
  const prices = product.variants.map((v) => product.flash.find((f) => f.variant_id === v.id)?.sale_price ?? v.price);
  const inStock = product.variants.some((v) => v.available > 0);
  const url = new URL(`/product/${product.slug}`, publicEnv.NEXT_PUBLIC_SITE_URL).toString();
  const flashEnds = product.flash.map((f) => f.ends_at).sort()[0];

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.short_description ?? undefined,
    image: images.map((i) => new URL(i.url, publicEnv.NEXT_PUBLIC_SITE_URL).toString()),
    sku: product.variants[0]?.sku,
    brand: product.brand ? { "@type": "Brand", name: product.brand.name } : undefined,
    offers: {
      "@type": "AggregateOffer",
      priceCurrency: "BDT",
      lowPrice: (Math.min(...(prices.length ? prices : [0])) / 100).toFixed(2),
      highPrice: (Math.max(...(prices.length ? prices : [0])) / 100).toFixed(2),
      offerCount: product.variants.length,
      availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
      url,
      seller: { "@type": "Organization", name: brand.name },
    },
    aggregateRating:
      product.rating_count > 0
        ? {
            "@type": "AggregateRating",
            ratingValue: Number(product.rating_avg).toFixed(1),
            reviewCount: product.rating_count,
          }
        : undefined,
  };

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
      <Breadcrumbs
        items={[
          ...trail.map((c) => ({ name: c.name, href: `/c/${c.slug}` })),
          { name: product.name, href: `/product/${product.slug}` },
        ]}
      />
      {product.package_select ? (
        <ContactFloat whatsapp={brand.contact.whatsapp} messenger={brand.social.messenger} productName={product.name} />
      ) : null}
      <div className="mt-4 flex flex-col gap-6">
        <PurchasePanel
          productId={product.id}
          name={product.name}
          category={product.category.name}
          variants={product.variants}
          flash={product.flash}
          image={images[0]?.url}
          packageSelect={product.package_select}
          contact={
            <ContactButtons
              whatsapp={brand.contact.whatsapp}
              messenger={brand.social.messenger}
              productName={product.name}
            />
          }
          details={
            <ProductTabs
              tabs={[
                {
                  id: "details",
                  label: "পণ্যের বিস্তারিত",
                  content: (
                    <div className="space-y-6">
                      {product.text_style.description?.hidden ? null : product.description ||
                        product.short_description ? (
                        <div style={styleCss(product.text_style.description)}>
                          <TickList
                            lines={(product.description || product.short_description || "").split("\n")}
                            className={`max-w-prose leading-relaxed ${product.text_style.description?.size ? "" : "text-base sm:text-lg"} ${product.text_style.description?.color ? "" : "text-foreground"}`}
                          />
                        </div>
                      ) : (
                        <p className="text-muted-foreground">এই পণ্যের বিস্তারিত শিগগিরই যোগ করা হবে।</p>
                      )}
                      {product.specs.length ? (
                        <div className="max-w-2xl">
                          {groups.map((g) => (
                            <table key={g} className="mt-4 w-full text-sm">
                              {groups.length > 1 ? <caption className="mb-2 text-left font-medium">{g}</caption> : null}
                              <tbody className="divide-y border-y">
                                {product.specs
                                  .filter((s) => s.group_name === g)
                                  .map((s) => (
                                    <tr key={s.label}>
                                      <th
                                        scope="row"
                                        className="w-2/5 py-2.5 pr-4 text-left font-normal text-muted-foreground"
                                      >
                                        {s.label}
                                      </th>
                                      <td className="py-2.5">{s.value}</td>
                                    </tr>
                                  ))}
                              </tbody>
                            </table>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  ),
                },
              ]}
            />
          }
          gallery={
            <div className="rounded-lg border bg-card p-3">
              <ProductGallery images={images} videos={product.videos} name={product.name} />
            </div>
          }
          heading={
            <div>
              {/* Body font (clear Bengali digits such as ১) on the page background, with normal line wrapping. */}
              {product.text_style.name?.hidden ? null : (
                <h1
                  className={`font-sans font-bold ${product.text_style.name?.size ? "" : "text-2xl leading-snug sm:text-3xl"} ${product.text_style.name?.color ? "" : "text-foreground"}`}
                  style={styleCss(product.text_style.name)}
                >
                  {product.name}
                </h1>
              )}
              {flashEnds ? (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-sale px-4 py-2.5 text-white">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Zap className="size-4 fill-accent text-accent" aria-hidden="true" />
                    Flash sale price
                  </span>
                  <Countdown endsAt={flashEnds} tone="light" />
                </div>
              ) : null}
            </div>
          }
        />
      </div>

      {together.length && product.variants[0] ? (
        <Reveal as="section" className="mt-6 rounded-lg border bg-card p-4 sm:p-5">
          <SectionHeading title="Frequently bought together" />
          <BoughtTogether
            items={[
              ...[
                {
                  id: product.id,
                  slug: product.slug,
                  name: product.name,
                  price: prices[0],
                  variant_id: product.variants[0].id,
                  available: product.variants[0].available,
                  variant_count: product.variants.length,
                  image: images[0]?.url ?? null,
                },
              ],
              ...together.map((t) => ({ ...t, image: mediaUrl(t.image_path) })),
            ]}
          />
        </Reveal>
      ) : null}

      {related.length ? (
        <Reveal as="section" className="mt-6 rounded-lg border bg-card p-4 sm:p-5">
          <SectionHeading
            title="You may also like"
            href={`/c/${product.category.slug}`}
            linkLabel={`More in ${product.category.name}`}
          />
          <ProductRail products={related} />
        </Reveal>
      ) : null}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}

/** One green ✅ per line of admin-written text. A tick the admin typed is dropped so it never shows twice. */
function TickList({ lines, className }: { lines: string[]; className?: string }) {
  const items = lines.map((l) => l.replace(/^\s*(?:✅|✔️?|☑️?|[-•*])\s*/u, "").trim()).filter(Boolean);
  return (
    <ul className={cn("space-y-2", className)}>
      {items.map((t, i) => (
        <li key={i} className="flex gap-2">
          <span aria-hidden className="shrink-0">
            ✅
          </span>
          <span className="min-w-0">{t}</span>
        </li>
      ))}
    </ul>
  );
}
