import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BadgeCheck, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { BoughtTogether } from "@/components/product/bought-together";
import { ProductGallery } from "@/components/product/gallery";
import { PurchasePanel } from "@/components/product/purchase-panel";
import { ReviewForm } from "@/components/product/review-form";
import { Breadcrumbs } from "@/components/store/breadcrumbs";
import { ProductRail } from "@/components/store/product-grid";
import { Rating } from "@/components/store/rating";
import { SectionHeading } from "@/components/store/section-heading";
import { Skeleton } from "@/components/ui/skeleton";
import { getBrand } from "@/lib/brand/get-brand";
import {
  categoryTrail,
  getBoughtTogether,
  getCategories,
  getDeliveryZones,
  getProductBySlug,
  getRelatedProducts,
  getReviews,
  listProducts,
} from "@/lib/catalog/queries";
import { publicEnv } from "@/lib/env";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";

export async function generateStaticParams() {
  const { items } = await listProducts({ sort: "best", perPage: 48 });
  return items.length ? items.map((p) => ({ slug: p.slug })) : [{ slug: "__none" }];
}

export async function generateMetadata({ params }: PageProps<"/products/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const p = await getProductBySlug(slug);
  if (!p) return { title: "Product not found" };
  const image = mediaUrl(p.images[0]?.storage_path);
  const description =
    p.seo_description ?? p.short_description ?? `Buy ${p.name} online in Bangladesh with cash on delivery.`;
  return {
    title: p.seo_title ?? p.name,
    description,
    alternates: { canonical: `/products/${p.slug}` },
    openGraph: {
      title: p.name,
      description,
      type: "website",
      images: image ? [{ url: image, alt: p.images[0]?.alt || p.name }] : undefined,
    },
  };
}

export default function ProductPage({ params }: PageProps<"/products/[slug]">) {
  return (
    <Suspense fallback={<ProductSkeleton />}>
      <ProductContent params={params} />
    </Suspense>
  );
}

function ProductSkeleton() {
  return (
    <div className="mx-auto grid max-w-7xl gap-10 px-4 py-6 sm:px-6 lg:grid-cols-2">
      <Skeleton className="aspect-[4/5] rounded-xl" />
      <div className="space-y-4">
        <Skeleton className="h-10 w-3/4" />
        <Skeleton className="h-6 w-40" />
        <Skeleton className="h-12 w-full" />
      </div>
    </div>
  );
}

async function ProductContent({ params }: Pick<PageProps<"/products/[slug]">, "params">) {
  const { slug } = await params;
  const product = await getProductBySlug(slug);
  if (!product) notFound();
  const [brand, categories, zones, related, together, reviews] = await Promise.all([
    getBrand(),
    getCategories(),
    getDeliveryZones(),
    getRelatedProducts(product.id, product.category.id),
    getBoughtTogether(product.id),
    getReviews(product.id),
  ]);
  const trail = categoryTrail(categories, product.category.id);
  const images = product.images
    .map((i) => ({ url: mediaUrl(i.storage_path)!, alt: i.alt || product.name }))
    .filter((i) => i.url);
  const groups = [...new Set(product.specs.map((s) => s.group_name))];
  const prices = product.variants.map((v) => product.flash.find((f) => f.variant_id === v.id)?.sale_price ?? v.price);
  const inStock = product.variants.some((v) => v.available > 0);
  const url = new URL(`/products/${product.slug}`, publicEnv.NEXT_PUBLIC_SITE_URL).toString();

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
      lowPrice: (Math.min(...prices) / 100).toFixed(2),
      highPrice: (Math.max(...prices) / 100).toFixed(2),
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
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
      <Breadcrumbs
        items={[
          ...trail.map((c) => ({ name: c.name, href: `/c/${c.slug}` })),
          { name: product.name, href: `/products/${product.slug}` },
        ]}
      />
      <div className="mt-5 grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <ProductGallery images={images} videos={product.videos} name={product.name} />
        <div>
          {product.brand ? <p className="text-sm text-muted-foreground">{product.brand.name}</p> : null}
          <h1 className="mt-1 font-display text-3xl leading-tight font-medium tracking-[-0.015em] text-balance sm:text-4xl">
            {product.name}
          </h1>
          {product.rating_count > 0 ? (
            <a href="#reviews" className="mt-2 inline-block">
              <Rating value={Number(product.rating_avg)} count={product.rating_count} />
            </a>
          ) : null}
          {product.short_description ? <p className="mt-4 text-muted-foreground">{product.short_description}</p> : null}
          <div className="mt-6">
            <PurchasePanel
              productId={product.id}
              name={product.name}
              variants={product.variants}
              flash={product.flash}
            />
          </div>
          <ul className="mt-8 divide-y rounded-xl border text-sm">
            <li className="flex gap-3 p-4">
              <Truck className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium">Delivery</p>
                <ul className="mt-1 space-y-0.5 text-muted-foreground">
                  {zones.map((z) => (
                    <li key={z.code}>
                      {z.name}: {formatBDT(z.base_fee)}, {z.min_days} to {z.max_days} days
                      {z.free_shipping_threshold ? `, free over ${formatBDT(z.free_shipping_threshold)}` : ""}
                    </li>
                  ))}
                  {product.extra_delivery_fee > 0 ? (
                    <li>Large item: add {formatBDT(product.extra_delivery_fee)} to delivery</li>
                  ) : null}
                  {product.delivery_note ? <li>{product.delivery_note}</li> : null}
                </ul>
              </div>
            </li>
            {product.warranty ? (
              <li className="flex gap-3 p-4">
                <ShieldCheck className="size-5 shrink-0 text-primary" aria-hidden="true" />
                <div>
                  <p className="font-medium">Warranty</p>
                  <p className="mt-1 text-muted-foreground">{product.warranty}</p>
                </div>
              </li>
            ) : null}
            <li className="flex gap-3 p-4">
              <RotateCcw className="size-5 shrink-0 text-primary" aria-hidden="true" />
              <div>
                <p className="font-medium">Returns</p>
                <p className="mt-1 text-muted-foreground">
                  See our{" "}
                  <Link href="/return-refund-policy" className="text-primary underline-offset-4 hover:underline">
                    return and refund policy
                  </Link>
                  .
                </p>
              </div>
            </li>
          </ul>
        </div>
      </div>

      {together.length ? (
        <section className="mt-16">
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
        </section>
      ) : null}

      <div className="mt-16 grid gap-12 lg:grid-cols-[1.1fr_1fr] lg:gap-14">
        <section>
          <h2 className="font-display text-2xl font-medium">Description</h2>
          <div className="mt-4 max-w-prose leading-relaxed whitespace-pre-line text-foreground/90">
            {product.description ?? product.short_description}
          </div>
        </section>
        {product.specs.length ? (
          <section>
            <h2 className="font-display text-2xl font-medium">Specifications</h2>
            {groups.map((g) => (
              <table key={g} className="mt-4 w-full text-sm">
                {groups.length > 1 ? <caption className="mb-2 text-left font-medium">{g}</caption> : null}
                <tbody className="divide-y border-y">
                  {product.specs
                    .filter((s) => s.group_name === g)
                    .map((s) => (
                      <tr key={s.label}>
                        <th scope="row" className="w-2/5 py-2.5 pr-4 text-left font-normal text-muted-foreground">
                          {s.label}
                        </th>
                        <td className="py-2.5">{s.value}</td>
                      </tr>
                    ))}
                  <tr>
                    <th scope="row" className="py-2.5 pr-4 text-left font-normal text-muted-foreground">
                      SKU
                    </th>
                    <td className="py-2.5">{product.variants.map((v) => v.sku).join(", ")}</td>
                  </tr>
                </tbody>
              </table>
            ))}
          </section>
        ) : null}
      </div>

      <section id="reviews" className="mt-16 scroll-mt-24">
        <SectionHeading title="Ratings and reviews" />
        <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-5">
            {product.rating_count > 0 ? (
              <div>
                <p className="font-display text-5xl">{Number(product.rating_avg).toFixed(1)}</p>
                <Rating value={Number(product.rating_avg)} count={product.rating_count} className="mt-1" />
              </div>
            ) : (
              <p className="text-muted-foreground">
                No reviews yet. Customers who buy this product can review it after delivery.
              </p>
            )}
            <ReviewForm productId={product.id} />
          </div>
          {reviews.length ? (
            <ul className="divide-y">
              {reviews.map((r) => (
                <li key={r.id} className="py-5 first:pt-0">
                  <div className="flex items-center gap-3">
                    <Rating value={r.rating} count={0} className="[&>span:last-child]:hidden" />
                    {r.is_verified ? (
                      <span className="inline-flex items-center gap-1 text-xs text-success">
                        <BadgeCheck className="size-3.5" aria-hidden="true" /> Verified purchase
                      </span>
                    ) : null}
                  </div>
                  {r.title ? <p className="mt-2 font-medium">{r.title}</p> : null}
                  {r.body ? <p className="mt-1 text-foreground/90">{r.body}</p> : null}
                  <p className="mt-2 text-xs text-muted-foreground">
                    {r.author},{" "}
                    {new Date(r.created_at).toLocaleDateString("en-GB", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                    })}
                  </p>
                  {r.reply ? (
                    <p className="mt-3 rounded-md bg-surface p-3 text-sm">
                      <span className="font-medium">{brand.name} replied:</span> {r.reply}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      </section>

      {related.length ? (
        <section className="mt-16">
          <SectionHeading
            title="You may also like"
            href={`/c/${product.category.slug}`}
            linkLabel={`More in ${product.category.name}`}
          />
          <ProductRail products={related} />
        </section>
      ) : null}

      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
    </div>
  );
}
