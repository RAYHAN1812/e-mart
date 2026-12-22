import { ArrowDown, Flame, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Fragment, Suspense, type ReactNode } from "react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { LandingCountdown } from "@/components/landing/evergreen-countdown";
import { LandingIcon } from "@/components/landing/landing-icons";
import { LandingOrder } from "@/components/landing/landing-order";
import { RichTextView } from "@/components/landing/rich-text-view";
import { ShowcaseGallery, type ShowcaseMediaItem } from "@/components/landing/showcase-gallery";
import { Rating } from "@/components/store/rating";
import { bnDate } from "@/lib/bn";
import { getBrand } from "@/lib/brand/get-brand";
import { getProductBySlug, getReviews } from "@/lib/catalog/queries";
import { deliveryFees, enabledPaymentMethods } from "@/lib/checkout/server";
import { fontClasses } from "@/app/fonts";
import { whatsappUrl, type LandingBanner, type LayoutSection } from "@/lib/landing/config";
import { MIN_PERCENT_OF_STORE_PRICE } from "@/lib/landing/offer-guard";
import { bannerCountdown, bannersAt, currentTimeMs, resolveLayout, sectionOn } from "@/lib/landing/layout";
import { landingFontIds, landingTypographyCss } from "@/lib/landing/typography";
import { embedUrl, getLandingPage, getLandingPagePreview } from "@/lib/landing/queries";
import { requirePermission } from "@/lib/auth/session";
import { stripRichText } from "@/lib/landing/rich-text";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";

export async function generateMetadata({ params, searchParams }: PageProps<"/lp/[slug]">): Promise<Metadata> {
  if ((await searchParams).preview === "1")
    return { title: "Landing page preview", robots: { index: false, follow: false } };
  const lp = await getLandingPage((await params).slug);
  if (!lp) return { title: "Not found", robots: { index: false } };
  const plainTitle = stripRichText(lp.config.hero.title_html) || lp.headline;
  const plainSub =
    lp.config.seo.meta_description || stripRichText(lp.config.hero.subtitle_html) || lp.subheadline || plainTitle;
  return {
    title: lp.title,
    description: plainSub,
    // Ad landing pages duplicate the product page, so keep them out of search results.
    robots: { index: false, follow: true },
    openGraph: {
      title: plainTitle,
      description: plainSub,
      images: lp.hero_image_path ? [mediaUrl(lp.hero_image_path)!] : undefined,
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
  // ?preview=1 is the admin Preview link: signed-in marketing staff can open drafts. Everyone else is sent to sign in.
  const preview = (await searchParams).preview === "1";
  if (preview) await requirePermission("marketing.write");
  const lp = preview ? await getLandingPagePreview(slug) : await getLandingPage(slug);
  if (!lp?.product || lp.product.status !== "active") notFound();

  const [product, brand, methods, fees] = await Promise.all([
    getProductBySlug(lp.product.slug),
    getBrand(),
    enabledPaymentMethods(),
    deliveryFees(),
  ]);
  if (!product) notFound();

  const cfg = lp.config;
  const layout = resolveLayout(cfg);
  const on = (t: LayoutSection["type"]) => layout.some((s) => s.type === t && sectionOn(cfg, s));
  // Text written for this landing page replaces the product's own here only. Orders still record the real product.
  const productName = cfg.overrides.product_name || product.name;
  const description = cfg.overrides.short_description || product.short_description;
  const now = currentTimeMs();
  const showReviews = lp.show_reviews && on("reviews");
  // Reviews the shop wrote for this page and published win; only without any, the real reviews of the product are shown.
  const ownReviews = showReviews ? cfg.reviews.items.filter((r) => r.published) : [];
  const reviews = showReviews && !ownReviews.length ? await getReviews(product.id) : [];

  const heroImg = mediaUrl(lp.hero_image_path) ?? mediaUrl(product.images[0]?.storage_path);
  const video = embedUrl(lp.video_url, {
    autoplayMuted: cfg.hero.video_autoplay_muted,
    loop: cfg.hero.video_loop,
  });

  const flash = new Map(product.flash.map((f) => [f.variant_id, f.sale_price]));
  // This page's own prices. Checkout re-checks them in the database, so a wrong value here can only show, never charge.
  const offers = new Map(cfg.offers.items.filter((o) => o.enabled).map((o) => [o.variant_id, o]));
  const variants = product.variants.map((v) => {
    const found = offers.get(v.id);
    // Same floor as the database, so what is shown is what can be charged.
    const offer = found && found.price >= Math.ceil((v.price * MIN_PERCENT_OF_STORE_PRICE) / 100) ? found : undefined;
    const normal = flash.get(v.id) ?? v.price;
    return {
      id: v.id,
      title: v.title === "Default" ? productName : v.title,
      price: v.price,
      compare_at_price: offer?.original_price ?? v.compare_at_price,
      available: v.available,
      sale_price: offer && offer.price < normal ? offer.price : flash.get(v.id),
      free_delivery: v.options?._free_delivery === "1",
    };
  });
  const firstVariant = variants.find((v) => v.available > 0) ?? variants[0];
  const headlinePrice = firstVariant ? (firstVariant.sale_price ?? firstVariant.price) : null;

  const waHref = whatsappUrl(cfg.hero.whatsapp_phone, `Assalamu Alaikum! I want to order "${productName}".`);
  const callPhone = cfg.header.call_phone || brand.contact.phone || "";

  const showcaseImages: ShowcaseMediaItem[] = cfg.showcase.images.length
    ? cfg.showcase.images
        .map((img) => {
          const url = mediaUrl(img.path, "site-media");
          return url ? { url, alt: img.alt || productName } : null;
        })
        .filter((x): x is ShowcaseMediaItem => x !== null)
    : product.images
        .slice(0, 8)
        .map((img) => {
          const url = mediaUrl(img.storage_path);
          return url ? { url, alt: img.alt || productName } : null;
        })
        .filter((x): x is ShowcaseMediaItem => x !== null);

  const showHeaderBar = cfg.header.show_logo || (cfg.header.show_call_button && Boolean(callPhone));
  const showCountdown = cfg.countdown.enabled && (cfg.countdown.mode === "evergreen" || Boolean(lp.offer_ends_at));
  const showMediaBanner = Boolean(heroImg);
  const showMediaVideo = Boolean(video);
  const showFeatures = cfg.features.items.length > 0;
  const showShowcase = showcaseImages.length > 0;
  const showTrust = cfg.trust.enabled && cfg.trust.items.length > 0;
  const faqs = lp.faqs.filter((f) => f.enabled !== false);
  const showFaq = faqs.length > 0;
  const typoCss = landingTypographyCss(cfg.typography);
  const fontCls = fontClasses(landingFontIds(cfg.typography));

  const bannerRow = (pos: LandingBanner["position"]) => {
    const list = bannersAt(cfg, pos, now);
    if (!list.length) return null;
    return (
      <div className="space-y-3">
        {list.map((b) => {
          const src = mediaUrl(b.image_path, "site-media");
          if (!src) return null;
          const img = (
            <Image
              src={src}
              alt={b.alt || ""}
              width={1200}
              height={400}
              sizes="(min-width: 1024px) 1024px, 100vw"
              className="h-auto w-full rounded-2xl border border-black/10 shadow-sm"
            />
          );
          const cd = bannerCountdown(b, now);
          return (
            <div
              key={b.id}
              data-banner={b.id}
              className={b.device === "mobile" ? "sm:hidden" : b.device === "desktop" ? "hidden sm:block" : ""}
            >
              {b.link_url ? (
                <a
                  href={b.link_url}
                  {...(b.link_url.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  {img}
                </a>
              ) : (
                img
              )}
              {cd ? (
                <div data-banner-countdown={b.id} className="mt-2 flex justify-center">
                  <LandingCountdown
                    mode="fixed"
                    endsAt={cd.endsAtIso}
                    storageKey={`${lp.slug}.${b.id}`}
                    label={cd.label || "অফার শেষ হতে বাকি"}
                    accentColor={cfg.theme.cta_bg_color}
                    textColor={cfg.theme.cta_text_color}
                  />
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  const sectionNodes: Partial<Record<LayoutSection["type"], ReactNode>> = {
    media: (
      <>
        {showMediaVideo ? (
          <section className="overflow-hidden rounded-2xl border border-black/10 bg-black shadow-lg">
            <iframe
              src={video!}
              title={`${productName} video`}
              className="aspect-video w-full"
              allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
              allowFullScreen
            />
          </section>
        ) : null}

        {showMediaBanner ? (
          <section
            className="relative overflow-hidden rounded-2xl border border-black/10 shadow-md"
            style={{ backgroundColor: cfg.theme.card_bg_color }}
          >
            <div className="relative aspect-[16/9] w-full">
              <Image
                src={heroImg!}
                alt={productName}
                fill
                priority
                sizes="(min-width: 1024px) 1024px, 100vw"
                className="object-contain"
              />
            </div>
          </section>
        ) : null}
      </>
    ),
    trust: (
      <>
        {showTrust ? (
          <ul className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {cfg.trust.items.map((item, i) => (
              <li
                key={`${item.title}-${i}`}
                className="flex items-center gap-3 rounded-xl border border-black/10 p-4 shadow-xs"
                style={{ backgroundColor: cfg.theme.card_bg_color }}
              >
                <span
                  className="grid size-10 shrink-0 place-items-center rounded-lg"
                  style={{
                    backgroundColor: `${cfg.theme.accent_color}15`,
                    color: cfg.theme.accent_color,
                  }}
                >
                  <LandingIcon name={item.icon} className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-bold">{item.title}</p>
                  {item.subtitle ? (
                    <p className="text-xs" style={{ color: cfg.theme.muted_color }}>
                      {item.subtitle}
                    </p>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}
      </>
    ),
    features: (
      <>
        {showFeatures ? (
          <section
            className="space-y-5 rounded-2xl border border-black/10 p-5 shadow-sm sm:p-8"
            style={{ backgroundColor: cfg.theme.card_bg_color }}
          >
            <h2 data-lp="features_title" className="text-center font-display text-2xl font-bold sm:text-3xl">
              <RichTextView html={cfg.features.title_html} fallback="কেন এই পণ্যটি নিবেন?" />
            </h2>
            <ul className="grid gap-3.5 sm:grid-cols-2">
              {cfg.features.items.map((f) => (
                <li
                  key={f.id}
                  className="flex items-start gap-3 rounded-xl border border-black/8 p-3.5"
                  style={{ backgroundColor: cfg.theme.bg_color }}
                >
                  {f.icon === "none" ? null : f.icon === "tick" ? (
                    <span aria-hidden className="mt-0.5 shrink-0 text-xl leading-8">
                      ✅
                    </span>
                  ) : (
                    <span
                      className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-white"
                      style={{ backgroundColor: cfg.theme.accent_color }}
                    >
                      <LandingIcon name={f.icon} className="size-4" />
                    </span>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <p data-lp="features_item" className="text-sm font-semibold sm:text-base">
                      {f.title}
                    </p>
                    {f.description ? (
                      <p className="text-xs leading-relaxed sm:text-sm" style={{ color: cfg.theme.muted_color }}>
                        {f.description}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            <div className="flex justify-center pt-1">
              <a
                href="#order"
                data-lp="cta"
                className="inline-flex h-11 items-center gap-2 rounded-xl px-7 text-sm font-bold shadow-xs hover:opacity-95 sm:text-base"
                style={{ backgroundColor: cfg.theme.cta_bg_color, color: cfg.theme.cta_text_color }}
              >
                {lp.cta_label}
              </a>
            </div>
          </section>
        ) : null}
      </>
    ),
    showcase: (
      <>
        {showShowcase ? (
          <section className="space-y-4">
            <h2 data-lp="showcase_title" className="text-center font-display text-2xl font-bold sm:text-3xl">
              <RichTextView html={cfg.showcase.title_html} fallback="পণ্যের ছবি ও বিস্তারিত দেখুন" />
            </h2>
            <ShowcaseGallery images={showcaseImages} cardBg={cfg.theme.card_bg_color} />
          </section>
        ) : null}
      </>
    ),
    description: (
      <>
        {description ? (
          <section
            data-lp="description"
            className="rounded-2xl border border-black/10 p-5 text-sm leading-relaxed whitespace-pre-line shadow-xs sm:p-6 sm:text-base"
            style={{ backgroundColor: cfg.theme.card_bg_color }}
          >
            {description}
          </section>
        ) : null}
      </>
    ),
    reviews: (
      <>
        {ownReviews.length ? (
          <section className="space-y-4">
            <h2 data-lp="reviews_title" className="text-center font-display text-2xl font-bold sm:text-3xl">
              What customers say
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {ownReviews.map((r) => {
                const photo = r.image_path ? mediaUrl(r.image_path, "site-media") : null;
                return (
                  <li
                    key={r.id}
                    className="rounded-xl border border-black/10 p-4 text-sm shadow-xs"
                    style={{ backgroundColor: cfg.theme.card_bg_color }}
                  >
                    <Rating value={r.rating} count={1} className="[&>.tabular]:hidden" />
                    <p className="mt-2 whitespace-pre-line">{r.text}</p>
                    <div className="mt-3 flex items-center gap-2">
                      {photo ? (
                        <Image src={photo} alt="" width={32} height={32} className="size-8 rounded-full object-cover" />
                      ) : null}
                      <p className="text-xs" style={{ color: cfg.theme.muted_color }}>
                        {r.name}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
        {reviews.length ? (
          <section className="space-y-4">
            <h2 data-lp="reviews_title" className="text-center font-display text-2xl font-bold sm:text-3xl">
              What customers say
            </h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {reviews.slice(0, 6).map((r) => (
                <li
                  key={r.id}
                  className="rounded-xl border border-black/10 p-4 text-sm shadow-xs"
                  style={{ backgroundColor: cfg.theme.card_bg_color }}
                >
                  <div className="flex items-center justify-between">
                    <Rating value={r.rating} count={1} className="[&>.tabular]:hidden" />
                    <span className="text-xs" style={{ color: cfg.theme.muted_color }}>
                      {bnDate(r.created_at)}
                    </span>
                  </div>
                  {r.body ? <p className="mt-2 whitespace-pre-line">{r.body}</p> : null}
                  <p className="mt-2 text-xs" style={{ color: cfg.theme.muted_color }}>
                    {r.author}
                    {r.is_verified ? " • Verified buyer" : ""}
                  </p>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </>
    ),
    order: (
      <>
        <section
          id="order"
          className="scroll-mt-4 rounded-2xl border-2 p-4 shadow-lg sm:p-7"
          style={{
            backgroundColor: cfg.theme.card_bg_color,
            borderColor: cfg.theme.accent_color,
          }}
        >
          <div className="mb-5 text-center">
            <h2 data-lp="order_title" className="font-display text-2xl font-extrabold sm:text-3xl">
              Fill in the form below to order
            </h2>
            <p className="mt-1 text-sm" style={{ color: cfg.theme.muted_color }}>
              We’ll call you to confirm the order. Pay Cash on Delivery.
            </p>
          </div>
          <LandingOrder
            variants={variants}
            methods={methods}
            fees={fees}
            slug={lp.slug}
            ctaLabel={lp.cta_label}
            pricingMode={cfg.pricing.mode}
            pricingTitle={cfg.pricing.section_title}
            tiers={cfg.pricing.tiers.filter((t) => t.enabled !== false)}
            accentColor={cfg.theme.accent_color}
            ctaBgColor={cfg.theme.cta_bg_color}
            ctaTextColor={cfg.theme.cta_text_color}
            priceNote={cfg.sections.price_note}
            showDeliveryTime={cfg.sections.show_delivery_time}
          />
        </section>
      </>
    ),
    faq: (
      <>
        {showFaq ? (
          <section className="space-y-3">
            <h2 data-lp="faq_title" className="text-center font-display text-2xl font-bold sm:text-3xl">
              Frequently asked questions
            </h2>
            <div className="space-y-2">
              {faqs.map((f, i) => (
                <details
                  key={i}
                  className="rounded-xl border border-black/10 p-4 shadow-xs"
                  style={{ backgroundColor: cfg.theme.card_bg_color }}
                >
                  <summary data-lp="faq_item" className="cursor-pointer font-semibold">
                    {f.q}
                  </summary>
                  <p
                    className="mt-2 text-sm leading-relaxed whitespace-pre-line"
                    style={{ color: cfg.theme.muted_color }}
                  >
                    {f.a}
                  </p>
                </details>
              ))}
            </div>
          </section>
        ) : null}
      </>
    ),
  };

  const customSection = (s: LayoutSection): ReactNode => {
    if (s.type === "text") {
      const hasButton = Boolean(s.button_label && s.button_url);
      if (!s.title && !s.body_html && !hasButton) return null;
      return (
        <section
          className="space-y-3 rounded-2xl border border-black/10 p-5 shadow-xs sm:p-8"
          style={{ backgroundColor: cfg.theme.card_bg_color }}
        >
          {s.title ? (
            <h2 data-lp="custom_title" className="text-center font-display text-2xl font-bold sm:text-3xl">
              {s.title}
            </h2>
          ) : null}
          {s.body_html ? (
            <div data-lp="custom_body" className="text-sm leading-relaxed sm:text-base">
              <RichTextView html={s.body_html} fallback="" />
            </div>
          ) : null}
          {hasButton ? (
            <div className="flex justify-center pt-1">
              <a
                href={s.button_url}
                {...(s.button_url.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                data-lp="cta"
                className="inline-flex h-11 items-center rounded-xl px-7 text-sm font-bold shadow-xs hover:opacity-95 sm:text-base"
                style={{ backgroundColor: cfg.theme.cta_bg_color, color: cfg.theme.cta_text_color }}
              >
                {s.button_label}
              </a>
            </div>
          ) : null}
        </section>
      );
    }
    if (s.type === "image") {
      const src = mediaUrl(s.image_path, "site-media");
      if (!src) return null;
      const img = (
        <Image
          src={src}
          alt={s.image_alt || ""}
          width={1200}
          height={675}
          sizes="(min-width: 1024px) 1024px, 100vw"
          className="h-auto w-full rounded-2xl border border-black/10 shadow-sm"
        />
      );
      return s.button_url ? (
        <a
          href={s.button_url}
          {...(s.button_url.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {img}
        </a>
      ) : (
        img
      );
    }
    return null;
  };

  return (
    <div
      className={`lp-root flex min-h-dvh flex-col ${fontCls}`.trim()}
      style={{
        backgroundColor: cfg.theme.bg_color,
        color: cfg.theme.text_color,
      }}
    >
      {typoCss ? <style>{typoCss}</style> : null}
      {/* Topper announcement message */}
      {cfg.header.topper_message ? (
        <div
          data-lp="topper"
          className="px-4 py-2 text-center text-xs font-semibold sm:text-sm"
          style={{
            backgroundColor: cfg.header.topper_bg || cfg.theme.accent_color,
            color: cfg.header.topper_text || "#FFFFFF",
          }}
        >
          {cfg.header.topper_message}
        </div>
      ) : null}

      {/* Slim Header */}
      {showHeaderBar ? (
        <header
          className="border-b border-black/10 backdrop-blur-sm"
          style={{ backgroundColor: `${cfg.theme.card_bg_color}F2` }}
        >
          <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-3 px-4">
            {cfg.header.show_logo ? (
              <Link href="/" aria-label={`${brand.name} home`}>
                <BrandLogo brand={brand} className="[&_img]:size-8 [&_span]:text-xl" />
              </Link>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              {cfg.header.show_call_button && callPhone ? (
                <a
                  href={`tel:${callPhone}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-black/10 px-3 py-1.5 text-xs font-semibold sm:text-sm"
                  style={{ color: cfg.theme.accent_color, backgroundColor: cfg.theme.card_bg_color }}
                >
                  <Phone className="size-3.5" aria-hidden />
                  <span>{callPhone}</span>
                </a>
              ) : null}
            </div>
          </div>
        </header>
      ) : null}

      <article
        className={`mx-auto w-full max-w-5xl flex-1 space-y-8 px-4 py-6 sm:space-y-10 sm:py-10 ${
          cfg.sections.show_sticky_bar ? "pb-24 sm:pb-10" : ""
        }`}
      >
        {bannerRow("top")}

        {/* Hero Section */}
        <section className="space-y-5 text-center">
          {cfg.hero.badge_text ? (
            <div className="flex justify-center">
              <span
                data-lp="badge"
                className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold tracking-wide shadow-xs sm:text-sm"
                style={{
                  backgroundColor: `${cfg.theme.accent_color}1A`,
                  color: cfg.theme.accent_color,
                }}
              >
                <Flame className="size-3.5" aria-hidden />
                {cfg.hero.badge_text}
              </span>
            </div>
          ) : null}

          <h1 data-lp="headline" className="font-display text-3xl leading-tight font-extrabold sm:text-4xl lg:text-5xl">
            <RichTextView html={cfg.hero.title_html} fallback={lp.headline} />
          </h1>

          {cfg.hero.subtitle_html || lp.subheadline ? (
            <div
              data-lp="subheadline"
              className="mx-auto max-w-3xl text-base leading-relaxed sm:text-lg"
              style={{ color: cfg.theme.muted_color }}
            >
              <RichTextView html={cfg.hero.subtitle_html} fallback={lp.subheadline} />
            </div>
          ) : null}

          {product.rating_count > 0 ? (
            <div className="flex items-center justify-center gap-2 text-sm">
              <Rating value={product.rating_avg} count={product.rating_count} className="text-sm" />
              <span style={{ color: cfg.theme.muted_color }}>Verified reviews</span>
            </div>
          ) : null}

          {lp.offer_text || showCountdown ? (
            <div
              className="mx-auto flex max-w-2xl flex-col items-center gap-3 rounded-2xl border p-4 shadow-xs"
              style={{
                backgroundColor: cfg.theme.card_bg_color,
                borderColor: `${cfg.theme.accent_color}33`,
              }}
            >
              {lp.offer_text ? (
                <p data-lp="offer" className="text-sm font-bold sm:text-base" style={{ color: cfg.theme.accent_color }}>
                  {lp.offer_text}
                </p>
              ) : null}
              {showCountdown ? (
                <LandingCountdown
                  mode={cfg.countdown.mode}
                  endsAt={lp.offer_ends_at}
                  evergreenHours={cfg.countdown.evergreen_hours}
                  storageKey={lp.slug}
                  label={cfg.countdown.label || "অফার শেষ হতে বাকি"}
                  accentColor={cfg.theme.cta_bg_color}
                  textColor={cfg.theme.cta_text_color}
                />
              ) : null}
            </div>
          ) : null}

          {cfg.sections.show_stock_urgency && cfg.sections.urgency_text ? (
            <p className="text-xs font-semibold text-amber-700 sm:text-sm">{cfg.sections.urgency_text}</p>
          ) : null}

          {/* Primary + WhatsApp CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <a
              href="#order"
              data-lp="cta"
              className="inline-flex h-12 items-center gap-2 rounded-xl px-8 text-base font-bold shadow-md transition-transform hover:-translate-y-0.5 hover:opacity-95 sm:h-13 sm:px-10 sm:text-lg"
              style={{
                backgroundColor: cfg.theme.cta_bg_color,
                color: cfg.theme.cta_text_color,
              }}
            >
              <ShoppingBag className="size-5" aria-hidden />
              <span>{lp.cta_label}</span>
              <ArrowDown className="size-4" aria-hidden />
            </a>

            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-12 items-center gap-2 rounded-xl bg-[#16A34A] px-6 text-base font-bold text-white shadow-md transition-transform hover:-translate-y-0.5 hover:bg-[#15803D] sm:h-13"
              >
                <MessageCircle className="size-5" aria-hidden />
                <span>{cfg.hero.whatsapp_label || "WhatsApp Order"}</span>
              </a>
            ) : null}
          </div>
        </section>

        {bannerRow("after_hero")}

        {layout.map((s) =>
          sectionOn(cfg, s) ? (
            <Fragment key={s.id}>
              {s.type === "order" ? bannerRow("before_order") : null}
              {s.type === "text" || s.type === "image" ? customSection(s) : (sectionNodes[s.type] ?? null)}
            </Fragment>
          ) : null,
        )}
      </article>

      {/* Footer */}
      {cfg.footer.show ? (
        <footer
          data-lp="footer"
          className="border-t border-black/10 px-4 py-6 text-center text-xs"
          style={{
            backgroundColor: cfg.theme.card_bg_color,
            color: cfg.theme.muted_color,
          }}
        >
          {cfg.footer.custom_text ? (
            <p className="mx-auto mb-2 max-w-2xl text-sm whitespace-pre-line" style={{ color: cfg.theme.text_color }}>
              {cfg.footer.custom_text}
            </p>
          ) : null}
          <p>
            © {brand.name}.
            {cfg.footer.show_policy_links ? (
              <>
                {" "}
                <Link href="/return-refund-policy" className="underline">
                  Return policy
                </Link>{" "}
                |{" "}
                <Link href="/privacy-policy" className="underline">
                  Privacy policy
                </Link>
              </>
            ) : null}
          </p>
        </footer>
      ) : null}

      {/* Sticky Mobile Order Bar */}
      {cfg.sections.show_sticky_bar ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-2 border-t border-black/10 px-3 py-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] sm:hidden"
          style={{ backgroundColor: cfg.theme.card_bg_color }}
        >
          <div className="min-w-0">
            <p className="truncate text-[11px]" style={{ color: cfg.theme.muted_color }}>
              {productName}
            </p>
            {headlinePrice !== null ? (
              <p className="text-base leading-tight font-extrabold text-sale">{formatBDT(headlinePrice)}</p>
            ) : null}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {waHref ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Order on WhatsApp"
                className="grid size-10 place-items-center rounded-lg bg-[#16A34A] text-white"
              >
                <MessageCircle className="size-5" aria-hidden />
              </a>
            ) : null}
            <a
              href="#order"
              data-lp="cta"
              className="inline-flex h-10 items-center rounded-lg px-4 text-sm font-bold shadow-xs"
              style={{
                backgroundColor: cfg.theme.cta_bg_color,
                color: cfg.theme.cta_text_color,
              }}
            >
              {lp.cta_label}
            </a>
          </div>
        </div>
      ) : null}
    </div>
  );
}
