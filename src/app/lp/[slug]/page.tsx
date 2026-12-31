import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { fontClasses } from "@/app/fonts";
import { BrandLogo } from "@/components/brand/brand-logo";
import { LandingOrder } from "@/components/landing/landing-order";
import { LandingView } from "@/components/landing/landing-view";
import { RefreshAt } from "@/components/landing/refresh-at";
import { requirePermission } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand/get-brand";
import { getProductBySlug, getProductForStaff, getReviews } from "@/lib/catalog/queries";
import { deliveryFees, enabledPaymentMethods } from "@/lib/checkout/server";
import { publicEnv } from "@/lib/env";
import { currentTimeMs, nextChange, resolveLayout, sectionLive } from "@/lib/landing/layout";
import { headlinePackPrice, shownPacks } from "@/lib/landing/packs";
import { alwaysFree, headlineVariant, landingFees, landingVariants } from "@/lib/landing/prices";
import { getLandingPage, getLandingPagePreview, landingBlocks, variantCosts } from "@/lib/landing/queries";
import { stripRichText } from "@/lib/landing/rich-text";
import { getTrackingIds, trackId } from "@/lib/catalog/tracking-ids";
import { landingFontIds } from "@/lib/landing/typography";
import { mediaUrl } from "@/lib/media";

const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

export async function generateMetadata({ params, searchParams }: PageProps<"/lp/[slug]">): Promise<Metadata> {
  if ((await searchParams).preview === "1")
    return { title: "Landing page preview", robots: { index: false, follow: false } };
  const lp = await getLandingPage((await params).slug);
  if (!lp) return { title: "Not found", robots: { index: false } };
  const { seo, hero } = lp.config;
  const plainTitle = stripRichText(hero.title_html) || lp.headline;
  const description = seo.meta_description || stripRichText(hero.subtitle_html) || lp.subheadline || plainTitle;
  const shareText = seo.og_description || description;
  const picture = mediaUrl(seo.og_image_path || lp.hero_image_path, "site-media");
  const url = `${site}/lp/${lp.slug}`;
  return {
    title: lp.title,
    description,
    // Ad landing pages repeat the product page, so they stay out of search results unless the owner switches it on.
    robots: { index: seo.index, follow: true },
    alternates: seo.index
      ? { canonical: seo.canonical === "product" && lp.product ? `${site}/product/${lp.product.slug}` : url }
      : undefined,
    openGraph: {
      title: seo.og_title || plainTitle,
      description: shareText,
      type: "website",
      siteName: (await getBrand()).name,
      url,
      images: picture ? [picture] : undefined,
    },
    twitter: {
      card: picture ? "summary_large_image" : "summary",
      title: seo.og_title || plainTitle,
      description: shareText,
      images: picture ? [picture] : undefined,
    },
  };
}

export default function LandingPageRoute({ params, searchParams }: PageProps<"/lp/[slug]">) {
  return (
    <Suspense fallback={<div className="min-h-dvh animate-pulse bg-secondary" />}>
      <Landing params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function Landing({ params, searchParams }: Pick<PageProps<"/lp/[slug]">, "params" | "searchParams">) {
  const { slug } = await params;
  // ?preview=1 is the admin Preview link: signed-in marketing staff see the saved draft. Everyone else must sign in.
  const preview = (await searchParams).preview === "1";
  if (preview) await requirePermission("marketing.write");
  const lp = preview ? await getLandingPagePreview(slug) : await getLandingPage(slug);
  // A product still being prepared shows in the staff preview only; for visitors its page does not exist.
  const draftProduct = preview && lp?.product?.status === "draft";
  if (!lp?.product || (lp.product.status !== "active" && !draftProduct)) notFound();

  const [product, brand, methods, fees, trackingIds] = await Promise.all([
    draftProduct ? getProductForStaff(lp.product.slug) : getProductBySlug(lp.product.slug),
    getBrand(),
    enabledPaymentMethods(),
    deliveryFees(),
    getTrackingIds().catch((): Record<string, string> => ({})),
  ]);
  if (!product) notFound();

  const cfg = lp.config;
  const now = currentTimeMs();
  const shown = resolveLayout(cfg).filter((s) => sectionLive(cfg, s, now));
  // Reviews written for this page win; only without any, the real reviews of the product are shown.
  const needsReviews =
    lp.show_reviews && shown.some((s) => s.type === "reviews") && !cfg.reviews.items.some((r) => r.published);
  const [reviews, blocks, costs] = await Promise.all([
    needsReviews ? getReviews(product.id) : [],
    landingBlocks(shown, { id: product.id, categoryId: product.category.id }),
    cfg.offers.items.length ? variantCosts(product.id) : [],
  ]);

  const flash = new Map(product.flash.map((f) => [f.variant_id, f.sale_price]));
  const productName = cfg.overrides.product_name || product.name;
  const variants = landingVariants(
    product.variants,
    cfg,
    now,
    productName,
    flash,
    new Map(costs),
    alwaysFree(cfg.delivery) ? 1 : product.free_delivery_min_qty,
  );
  const headline = headlineVariant(variants);
  const headlinePrice =
    headlinePackPrice(cfg.pricing, variants) ?? (headline ? (headline.sale_price ?? headline.price) : null);

  const jsonLd =
    cfg.seo.index && !preview && headline && headlinePrice !== null
      ? {
          "@context": "https://schema.org",
          "@type": "Product",
          name: productName,
          description: cfg.overrides.short_description || product.short_description || undefined,
          image: product.images.map((i) => mediaUrl(i.storage_path)).filter(Boolean),
          offers: {
            "@type": "Offer",
            url: `${site}/lp/${lp.slug}`,
            priceCurrency: "BDT",
            price: (headlinePrice / 100).toFixed(2),
            availability: headline.available > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          },
          ...(product.rating_count > 0
            ? {
                aggregateRating: {
                  "@type": "AggregateRating",
                  ratingValue: product.rating_avg,
                  reviewCount: product.rating_count,
                },
              }
            : {}),
        }
      : null;

  return (
    <>
      {preview ? (
        <p className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-950" role="status">
          Preview of the saved draft. Visitors can’t see this until it is published, and ordering is off here.
          {draftProduct ? " The product is still a draft too: set it to Active before you publish the page." : null}
        </p>
      ) : (
        <RefreshAt at={nextChange(cfg, now)} />
      )}
      <LandingView
        data={lp}
        product={product}
        brandName={brand.name}
        logo={<BrandLogo brand={brand} className="[&_img]:size-8 [&_span]:text-xl" />}
        phone={brand.contact.phone || ""}
        now={now}
        reviews={reviews}
        blocks={blocks}
        headlinePrice={headlinePrice}
        fontClassName={fontClasses(landingFontIds(cfg))}
        order={
          <LandingOrder
            variants={variants}
            methods={methods}
            fees={landingFees(fees, cfg.delivery)}
            delivery={cfg.delivery}
            product={{
              id: trackId(trackingIds, product.id),
              name: product.name,
              category: product.category.name,
              brand: product.brand?.name,
            }}
            slug={lp.slug}
            pricingMode={cfg.pricing.mode}
            pricingTitle={cfg.pricing.section_title}
            tiers={shownPacks(cfg.pricing)}
            accentColor={cfg.theme.accent_color}
            ctaBgColor={cfg.theme.cta_bg_color}
            ctaTextColor={cfg.theme.cta_text_color}
            priceNote={cfg.sections.price_note}
            showDeliveryTime={cfg.sections.show_delivery_time}
            design={cfg.checkout}
            texts={cfg.texts}
            shownName={cfg.overrides.product_name}
            picture={product.images[0]?.storage_path}
            preview={preview}
          />
        }
      />
      {jsonLd ? (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      ) : null}
    </>
  );
}
