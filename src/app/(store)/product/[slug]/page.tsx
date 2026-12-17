import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { cn } from "@/lib/utils";
import { BadgeCheck, RotateCcw, ShieldCheck, Star, Truck, Zap } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { Countdown } from "@/components/store/countdown";
import { BoughtTogether } from "@/components/product/bought-together";
import { ProductGallery } from "@/components/product/gallery";
import { ProductTabs } from "@/components/product/product-tabs";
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
import { bnDate, bnDigits, bnNum } from "@/lib/bn";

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

const zoneBangla: Record<string, string> = {
  dhaka_city: "ঢাকার ভিতরে",
  dhaka_suburbs: "ঢাকার আশপাশ",
  outside_dhaka: "ঢাকার বাহিরে",
};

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
      <Skeleton className="aspect-[4/5] rounded-xl" />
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
  const url = new URL(`/product/${product.slug}`, publicEnv.NEXT_PUBLIC_SITE_URL).toString();
  const flashEnds = product.flash.map((f) => f.ends_at).sort()[0];
  // The star breakdown is only drawn when every review behind the average is on the page.
  const breakdown =
    reviews.length > 0 && reviews.length === product.rating_count
      ? [5, 4, 3, 2, 1].map((n) => ({ n, count: reviews.filter((r) => r.rating === n).length }))
      : null;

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
      {/* Phones: image, then the details tabs, then name and price, then the buttons. */}
      <div className="mt-4 flex flex-col gap-6 lg:block">
        <div className="contents lg:grid lg:grid-cols-2 lg:gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_340px]">
          <div className="max-lg:order-1 lg:sticky lg:top-32 lg:row-span-2 lg:self-start xl:row-span-1">
            <div className="rounded-lg border bg-card p-3">
              <ProductGallery images={images} videos={product.videos} name={product.name} />
            </div>
          </div>
          <div className="rounded-lg border bg-card p-4 max-lg:order-3 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <Link
                href={`/c/${product.category.slug}`}
                className="rounded-full bg-surface px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                {product.category.name}
              </Link>
              {product.brand ? (
                <span className="rounded-full border px-3 py-1 text-xs font-medium">{product.brand.name}</span>
              ) : null}
            </div>
            {flashEnds ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-md bg-sale px-4 py-2.5 text-white">
                <span className="flex items-center gap-2 text-sm font-medium">
                  <Zap className="size-4 fill-accent text-accent" aria-hidden="true" />
                  Flash sale price
                </span>
                <Countdown endsAt={flashEnds} tone="light" />
              </div>
            ) : null}
            <h1 className="mt-3 font-display text-2xl leading-snug font-bold text-balance sm:text-3xl">
              {product.name}
            </h1>
            {product.rating_count > 0 ? (
              <a href="#reviews" className="mt-2 inline-block">
                <Rating value={Number(product.rating_avg)} count={product.rating_count} />
              </a>
            ) : null}
            {product.short_description ? (
              <p className="mt-4 whitespace-pre-line text-muted-foreground">{product.short_description}</p>
            ) : null}
            <ul className="mt-4 space-y-1.5 border-t pt-4 text-sm">
              <li>
                <span className="text-muted-foreground">Sold by:</span> {brand.name}
              </li>
              <li>
                <span className="text-muted-foreground">SKU:</span> {product.variants.map((v) => v.sku).join(", ")}
              </li>
              <li>
                <span className="text-muted-foreground">Availability:</span>{" "}
                {inStock ? (
                  <span className="font-medium text-success">In stock</span>
                ) : (
                  <span className="font-medium text-destructive">Out of stock</span>
                )}
              </li>
            </ul>
          </div>
          <aside
            aria-label="Buy"
            className="rounded-lg border bg-card p-4 max-lg:order-4 sm:p-5 lg:col-start-2 xl:sticky xl:top-32 xl:col-start-3 xl:row-start-1 xl:self-start"
          >
            <div>
              <PurchasePanel
                productId={product.id}
                name={product.name}
                variants={product.variants}
                flash={product.flash}
                image={images[0]?.url}
              />
            </div>
            <ul className="mt-4 grid gap-3 border-t pt-4 text-sm">
              <li className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                  <Truck className="size-5" aria-hidden="true" />
                </span>
                <div>
                  <p className="font-medium">Delivery</p>
                  <ul className="mt-1 space-y-0.5 text-muted-foreground">
                    {product.free_delivery_min_qty ? (
                      <li className="font-medium text-success">
                        Free delivery when you order {product.free_delivery_min_qty} or more
                      </li>
                    ) : null}
                    {zones.map((z) => {
                      const own = z.code === "dhaka_city" ? product.delivery_fee_inside : product.delivery_fee_outside;
                      return (
                        <li key={z.code}>
                          {z.name}: {formatBDT(own ?? z.base_fee)}, {bnNum(z.min_days)}-{bnNum(z.max_days)} days
                          {z.free_shipping_threshold ? `, free over ${formatBDT(z.free_shipping_threshold)}` : ""}
                        </li>
                      );
                    })}
                    {product.extra_delivery_fee > 0 ? (
                      <li>Large item: add {formatBDT(product.extra_delivery_fee)} to delivery</li>
                    ) : null}
                    {product.delivery_note ? <li>{product.delivery_note}</li> : null}
                  </ul>
                </div>
              </li>
              {product.warranty ? (
                <li className="flex gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                    <ShieldCheck className="size-5" aria-hidden="true" />
                  </span>
                  <div>
                    <p className="font-medium">Warranty</p>
                    <p className="mt-1 text-muted-foreground">{product.warranty}</p>
                  </div>
                </li>
              ) : null}
              <li className="flex gap-3">
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
                  <RotateCcw className="size-5" aria-hidden="true" />
                </span>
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
          </aside>
        </div>
        <ProductTabs
          className="max-lg:order-2 lg:mt-6"
          tabs={[
            {
              id: "details",
              label: "পণ্যের বিস্তারিত",
              content: (
                <div className="space-y-6">
                  {product.description || product.short_description ? (
                    <TickList
                      lines={(product.description || product.short_description || "").split("\n")}
                      className="max-w-prose text-base leading-relaxed text-foreground sm:text-lg"
                    />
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
                            <tr>
                              <th scope="row" className="py-2.5 pr-4 text-left font-normal text-muted-foreground">
                                SKU
                              </th>
                              <td className="py-2.5">{product.variants.map((v) => v.sku).join(", ")}</td>
                            </tr>
                          </tbody>
                        </table>
                      ))}
                    </div>
                  ) : null}
                  <section
                    aria-labelledby="delivery-policy"
                    className="max-w-prose space-y-5 border-t pt-6 text-[15px] leading-relaxed"
                  >
                    <h2 id="delivery-policy" className="text-lg font-semibold text-primary">
                      ডেলিভারি এবং রিটার্ন পলিসি
                    </h2>
                    <div>
                      <h3 className="font-semibold">ডেলিভারি চার্জ ও সময়</h3>
                      <ul className="mt-2 space-y-1.5">
                        {product.free_delivery_min_qty ? (
                          <li className="font-medium text-success">
                            ✅ {product.free_delivery_min_qty}টি বা বেশি অর্ডার করলে ডেলিভারি ফ্রি
                          </li>
                        ) : null}
                        {zones.map((z) => {
                          const own =
                            z.code === "dhaka_city" ? product.delivery_fee_inside : product.delivery_fee_outside;
                          return (
                            <li key={z.code}>
                              ✅ {zoneBangla[z.code] ?? z.name}: {formatBDT(own ?? z.base_fee)} ({z.min_days}-
                              {z.max_days} দিনে ডেলিভারি)
                              {z.free_shipping_threshold
                                ? `, ${formatBDT(z.free_shipping_threshold)}-এর বেশি অর্ডারে ফ্রি`
                                : ""}
                            </li>
                          );
                        })}
                        {product.extra_delivery_fee > 0 ? (
                          <li>
                            ✅ বড় বা ভারী পণ্য: ডেলিভারি চার্জের সাথে অতিরিক্ত {formatBDT(product.extra_delivery_fee)}
                          </li>
                        ) : null}
                        {product.delivery_note ? <li>✅ {product.delivery_note}</li> : null}
                      </ul>
                    </div>
                    <div>
                      <h3 className="font-semibold">ক্যাশ অন ডেলিভারি</h3>
                      <p className="mt-2">✅ সারা বাংলাদেশে ক্যাশ অন ডেলিভারি। পণ্য হাতে পেয়ে দেখে টাকা দিন।</p>
                    </div>
                    {product.warranty ? (
                      <div>
                        <h3 className="font-semibold">ওয়ারেন্টি</h3>
                        <p className="mt-2">✅ {product.warranty}</p>
                      </div>
                    ) : null}
                    <div>
                      <h3 className="font-semibold">রিটার্ন পলিসি</h3>
                      <p className="mt-2">
                        ✅ ডেলিভারির সময় পণ্য দেখে নিন। পণ্যে ত্রুটি থাকলে বা ভুল পণ্য পেলে ডেলিভারিম্যানের সামনেই ফেরত দিতে
                        পারবেন। বিস্তারিত জানতে{" "}
                        <Link
                          href="/return-refund-policy"
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          রিটার্ন ও রিফান্ড নীতি
                        </Link>{" "}
                        দেখুন।
                      </p>
                    </div>
                  </section>
                </div>
              ),
            },
            {
              id: "reviews",
              label: product.rating_count > 0 ? `রিভিউ (${product.rating_count})` : "রিভিউ",
              content: (
                <div className="grid gap-8 lg:grid-cols-[1fr_1.4fr]">
                  <div className="space-y-5">
                    {product.rating_count > 0 ? (
                      <div data-reveal="" className="rounded-lg bg-surface p-5">
                        <div className="flex items-end gap-3">
                          <p className="font-display text-6xl leading-none">
                            {bnDigits(Number(product.rating_avg).toFixed(1))}
                          </p>
                          <div className="pb-1">
                            <Rating value={Number(product.rating_avg)} count={product.rating_count} />
                            <p className="mt-0.5 text-xs text-muted-foreground">out of 5</p>
                          </div>
                        </div>
                        {breakdown ? (
                          <ul className="mt-5 space-y-1.5" aria-label="Ratings by stars">
                            {breakdown.map(({ n, count }) => (
                              <li key={n} className="flex items-center gap-3 text-xs">
                                <span className="tabular flex w-7 items-center gap-0.5">
                                  {bnNum(n)}
                                  <Star className="size-3 fill-accent stroke-accent" aria-hidden="true" />
                                </span>
                                <span className="h-2 flex-1 overflow-hidden rounded-full bg-background">
                                  <span
                                    className="block h-full rounded-full bg-accent"
                                    style={{ width: `${(count / reviews.length) * 100}%` }}
                                  />
                                </span>
                                <span className="tabular w-6 text-right text-muted-foreground">{bnNum(count)}</span>
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : (
                      <p className="text-muted-foreground">
                        No reviews yet. Customers who buy this product can review it after delivery.
                      </p>
                    )}
                    <ReviewForm productId={product.id} />
                  </div>
                  {reviews.length ? (
                    <ul className="space-y-3">
                      {reviews.map((r, i) => (
                        <li
                          key={r.id}
                          data-reveal=""
                          style={{ "--i": i } as React.CSSProperties}
                          className="rounded-lg border p-5"
                        >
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
                            {r.author}, {bnDate(r.created_at)}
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
              ),
            },
          ]}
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
