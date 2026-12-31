import { SiteText, siteTextValue } from "@/components/site-text";
import { getTrackingIds } from "@/lib/catalog/tracking-ids";
import { styleCss } from "@/lib/catalog/text-style";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { langOf } from "@/lib/bn";
import { cn } from "@/lib/utils";
import { Zap } from "lucide-react";
import { Reveal } from "@/components/motion/reveal";
import { Countdown } from "@/components/store/countdown";
import { BoughtTogether } from "@/components/product/bought-together";
import { ProductGallery } from "@/components/product/gallery";
import { ProductTabs } from "@/components/product/product-tabs";
import { ContactButtons, ContactFloat } from "@/components/product/contact-buttons";
import { getUiSettings } from "@/lib/ui-settings/get";
import { shopLook } from "@/lib/ui-settings/grid-style";
import { ProductInfoLines } from "@/components/product/info-lines";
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
  // Every active product is built ahead of time, so the first visitor to any product gets the saved page. The list
  // is read page by page (48 at most per page) until the shop's own product count is reached. The only guard is a
  // time budget (so a very large catalogue can't stall a build); anything left over is built on first visit.
  const PER_PAGE = 48;
  const started = Date.now();
  const slugs: string[] = [];
  let total = Infinity;
  for (let page = 1; slugs.length < total && Date.now() - started < 120_000; page++) {
    const res = await listProducts({ sort: "best", perPage: PER_PAGE, page });
    total = res.total;
    if (!res.items.length) break;
    slugs.push(...res.items.map((p) => p.slug));
  }
  return slugs.length ? slugs.map((slug) => ({ slug })) : [{ slug: "__none" }];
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
  const [brand, categories, related, together, ui, trackIds] = await Promise.all([
    getBrand(),
    getCategories(),
    getRelatedProducts(product.id, product.category.id),
    getBoughtTogether(product.id),
    getUiSettings(),
    getTrackingIds(),
  ]);
  const descText = product.text_style.description?.text || product.description || product.short_description || "";
  const descriptionNode =
    product.text_style.description?.hidden || !descText ? null : (
      <div lang={langOf(descText)} style={styleCss(product.text_style.description)}>
        <TickList
          lines={descText.split("\n")}
          className={cn(
            "max-w-prose leading-relaxed",
            product.text_style.description?.size ? "" : "text-base sm:text-lg",
            product.text_style.description?.color ? "" : "text-foreground",
          )}
        />
      </div>
    );
  // On phones the text stands on its own above the details table. Package products keep it inside পণ্যের বিস্তারিত,
  // so the packages come right after that block (unless the owner hid the block).
  const textApart =
    product.specs.length > 0 && (!product.package_select || Boolean(product.text_style.details_tab?.hidden));
  const trail = categoryTrail(categories, product.category.id);
  const images = product.images
    .map((i) => ({
      url: mediaUrl(i.storage_path)!,
      alt: i.alt || product.name,
      caption: i.caption,
      description: i.description,
    }))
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
      {/* On mobile product pages the category chips under the header are hidden (they stay on the homepage). */}
      <style>{".mobile-cat-chips{display:none!important}"}</style>
      <Breadcrumbs
        items={[
          ...trail.map((c) => ({ name: c.name, href: `/c/${c.slug}` })),
          { name: product.name, href: `/product/${product.slug}` },
        ]}
      />
      {product.package_select ? (
        <ContactFloat
          whatsapp={brand.contact.whatsapp}
          messenger={brand.social.messenger}
          productName={product.name}
          whatsappStyle={product.text_style.whatsapp_label}
          messengerStyle={product.text_style.messenger_label}
          buttons={ui.buttons}
          className="max-lg:hidden"
        />
      ) : null}
      <div className="mt-4 flex flex-col gap-6">
        <PurchasePanel
          productId={product.id}
          trackingId={trackIds[product.id]}
          name={product.name}
          category={product.category.name}
          brand={product.brand?.name}
          variants={product.variants}
          flash={product.flash}
          image={images[0]?.url}
          packageSelect={product.package_select}
          priceStyle={product.text_style.price}
          packageHeadingStyle={product.text_style.package_heading}
          orderButtonStyle={product.text_style.order_button}
          cartButtonStyle={product.text_style.cart_button}
          colors={ui.buttons}
          detailsMobile
          description={textApart ? descriptionNode : null}
          contact={
            <ContactButtons
              whatsapp={brand.contact.whatsapp}
              messenger={brand.social.messenger}
              productName={product.name}
              whatsappStyle={product.text_style.whatsapp_label}
              messengerStyle={product.text_style.messenger_label}
              phone={brand.contact.phone}
              buttons={ui.buttons}
            />
          }
          details={
            product.text_style.details_tab?.hidden ? null : (
              <ProductTabs
                tabs={[
                  {
                    id: "details",
                    label: product.text_style.details_tab?.text || "পণ্যের বিস্তারিত",
                    content: (
                      <div className="space-y-6 font-sans">
                        <div className={textApart ? "max-lg:hidden" : undefined}>
                          {product.text_style.description?.hidden
                            ? null
                            : (descriptionNode ?? (
                                <p lang="bn" className="text-muted-foreground">
                                  এই পণ্যের বিস্তারিত শিগগিরই যোগ করা হবে।
                                </p>
                              ))}
                        </div>
                        {product.specs.length ? (
                          <div className="max-w-2xl">
                            {groups.map((g) => (
                              <table key={g} className="mt-4 w-full text-sm sm:text-base">
                                {groups.length > 1 ? (
                                  <caption className="mb-2 text-left font-semibold">{g}</caption>
                                ) : null}
                                <tbody className="divide-y border-y">
                                  {product.specs
                                    .filter((s) => s.group_name === g)
                                    .map((s) => (
                                      <tr key={s.label}>
                                        <th
                                          scope="row"
                                          className="w-2/5 py-3 pr-4 text-left font-medium text-foreground/75"
                                        >
                                          {s.label}
                                        </th>
                                        <td className="py-3 text-foreground">{s.value}</td>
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
            )
          }
          gallery={
            <div className="rounded-xl border bg-card p-3 sm:p-4">
              <ProductGallery images={images} videos={product.videos} name={product.name} />
            </div>
          }
          heading={
            <>
              {/* Hind Siliguri body font renders Bengali digits such as ১ cleanly on a transparent background. */}
              {product.text_style.name?.hidden ? null : (
                <h1
                  lang={langOf(product.text_style.name?.text || product.name)}
                  className={cn(
                    "t-title t-name min-w-0 flex-[1_1_14rem] font-sans tracking-normal text-wrap",
                    product.text_style.name?.bold === undefined ? "font-bold" : "",
                    !product.text_style.name?.bg && "bg-transparent",
                    product.text_style.name?.size ? "" : "text-2xl leading-[1.4] sm:text-3xl lg:text-[32px]",
                    product.text_style.name?.color ? "" : "text-foreground",
                  )}
                  style={styleCss(product.text_style.name)}
                >
                  {product.text_style.name?.text || product.name}
                </h1>
              )}
              {flashEnds ? (
                <div className="mt-4 flex w-full basis-full flex-wrap items-center justify-between gap-3 rounded-md bg-sale px-4 py-2.5 text-white">
                  <span className="flex items-center gap-2 text-sm font-medium">
                    <Zap className="size-4 fill-accent text-accent" aria-hidden="true" />
                    Flash sale price
                  </span>
                  <Countdown endsAt={flashEnds} tone="light" />
                </div>
              ) : null}
              <ProductInfoLines
                statusLine={product.status_line}
                estimatedDeliveryLine={product.estimated_delivery_line}
              />
            </>
          }
        />
        <SiteText slot="product.notice" as="p" className="block rounded-lg border bg-secondary/40 p-3 text-sm" />
      </div>

      {together.length && product.variants[0] ? (
        <Reveal as="section" className="mt-6 rounded-lg border bg-card p-4 sm:p-5">
          <SectionHeading title={(await siteTextValue("product.together")) ?? ""} slot="product.together" />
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
                  tracking_id: trackIds[product.id],
                  category_name: product.category.name,
                  brand_name: product.brand?.name ?? null,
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
            title={(await siteTextValue("product.related")) ?? ""}
            slot="product.related"
            href={`/c/${product.category.slug}`}
            linkLabel={`More in ${product.category.name}`}
          />
          <ProductRail products={related} look={shopLook(ui.grid)} />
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
