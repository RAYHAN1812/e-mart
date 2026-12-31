import { ArrowDown, Flame, MessageCircle, Phone, ShoppingBag } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { Fragment, type CSSProperties, type ReactNode } from "react";
import { LandingCountdown } from "@/components/landing/evergreen-countdown";
import { LandingBannerCard } from "@/components/landing/landing-banner";
import { LandingVideo, sectionItems } from "@/components/landing/landing-blocks";
import { LandingIcon } from "@/components/landing/landing-icons";
import { RichTextView } from "@/components/landing/rich-text-view";
import { SectionBox } from "@/components/landing/section-box";
import { ShowcaseGallery, type ShowcaseMediaItem } from "@/components/landing/showcase-gallery";
import { ProductCard, toCardData } from "@/components/store/product-card";
import { Rating } from "@/components/store/rating";
import { bnDate, langOf } from "@/lib/bn";
import type { ProductCardRow, Review } from "@/lib/catalog/types";
import {
  buildVideoEmbedUrl,
  readableTextColor,
  whatsappUrl,
  type LandingBanner,
  type LandingConfig,
  type LayoutSection,
  type SectionStyle,
} from "@/lib/landing/config";
import { bannersAt, campaignOpen, resolveLayout, sectionLive } from "@/lib/landing/layout";
import {
  hasBackground,
  landingCheckoutCss,
  landingStyleCss,
  landingVars,
  SPACING_CLASS,
  WIDTH_CLASS,
} from "@/lib/landing/section-style";
import { HERO_ID, landingTypographyCss, styledSections } from "@/lib/landing/typography";
import { stripRichText } from "@/lib/landing/rich-text";
import { textOf } from "@/lib/landing/texts";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { TickerPause } from "@/components/store/ticker-pause";
import { cn } from "@/lib/utils";

/** Everything the page shows. The public page and the editor's live preview draw the same component with it. */
export type LandingViewData = {
  slug: string;
  headline: string;
  subheadline: string | null;
  hero_image_path: string | null;
  video_url: string | null;
  offer_text: string | null;
  offer_ends_at: string | null;
  cta_label: string;
  show_reviews: boolean;
  faqs: { q: string; a: string; enabled?: boolean }[];
  config: LandingConfig;
};

export type LandingViewProduct = {
  name: string;
  short_description: string | null;
  images: { storage_path: string; alt: string | null }[];
  rating_avg: number;
  rating_count: number;
};

const CARD = "lp-card border border-[var(--lp-border)]";
const cardStyle: CSSProperties = { backgroundColor: "var(--lp-card)", color: "var(--lp-text)" };
const muted: CSSProperties = { color: "var(--lp-muted)" };
const cta: CSSProperties = { backgroundColor: "var(--lp-cta)", color: "var(--lp-cta-ink)" };
/** A button with its own colour gets the text colour that is easiest to read on it. */
const buttonStyle = (st: SectionStyle): CSSProperties =>
  st.button_bg ? { backgroundColor: st.button_bg, color: readableTextColor(st.button_bg) } : cta;
const H2 = "lp-text text-center font-display text-2xl font-bold sm:text-3xl";
const external = (url: string) =>
  url.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : undefined;

export function LandingView({
  data,
  product,
  brandName,
  logo,
  phone,
  now,
  reviews,
  blocks,
  order,
  headlinePrice,
  fontClassName,
}: {
  data: LandingViewData;
  product: LandingViewProduct;
  brandName: string;
  logo: ReactNode;
  phone: string;
  now: number;
  /** Real reviews of the product, used when the page has no published reviews of its own. */
  reviews: Review[];
  /** Products of each product block, by section id. */
  blocks: Record<string, ProductCardRow[]>;
  order: ReactNode;
  headlinePrice: number | null;
  fontClassName?: string;
}) {
  const cfg = data.config;
  const theme = cfg.theme;
  const layout = resolveLayout(cfg);
  const shown = layout.filter((s) => sectionLive(cfg, s, now));
  const productName = cfg.overrides.product_name || product.name;
  const description = cfg.overrides.short_description || product.short_description;
  const ownReviews = data.show_reviews ? cfg.reviews.items.filter((r) => r.published) : [];

  const heroImg = data.hero_image_path
    ? mediaUrl(data.hero_image_path, "site-media")
    : mediaUrl(product.images[0]?.storage_path);
  const video = buildVideoEmbedUrl(data.video_url, {
    autoplayMuted: cfg.hero.video_autoplay_muted,
    loop: cfg.hero.video_loop,
  });
  const waHref = whatsappUrl(cfg.hero.whatsapp_phone, textOf(cfg.texts, "wa_message", { product: productName }));
  const callPhone = cfg.header.call_phone || phone;
  const callText = textOf(cfg.texts, "call_button", { phone: callPhone });
  const showCall = cfg.header.show_call_button && !!callPhone && !!callText;
  const ratingLabel = textOf(cfg.texts, "rating_label");
  const verified = textOf(cfg.texts, "review_verified");
  const barButton = textOf(cfg.texts, "bar_button", { button: data.cta_label });
  const copyright = textOf(cfg.texts, "footer_copy", { brand: brandName });
  const policies = cfg.footer.show_policy_links
    ? (
        [
          ["footer_returns", "/return-refund-policy"],
          ["footer_privacy", "/privacy-policy"],
        ] as const
      ).filter(([key]) => textOf(cfg.texts, key))
    : [];

  const pictures = cfg.showcase.images.length
    ? cfg.showcase.images.map((i) => ({ url: mediaUrl(i.path, "site-media"), alt: i.alt, caption: i.alt }))
    : product.images.slice(0, 8).map((i) => ({ url: mediaUrl(i.storage_path), alt: i.alt, caption: "" }));
  const showcase = pictures.flatMap((i): ShowcaseMediaItem[] =>
    i.url ? [{ url: i.url, alt: i.alt || productName, caption: i.caption }] : [],
  );

  // The offer text and the page countdown belong to the campaign, like the landing prices.
  const offerOn = campaignOpen(cfg, now);
  const campaignEnd = cfg.campaign.ends_at ? new Date(`${cfg.campaign.ends_at}:00+06:00`).toISOString() : null;
  const countdownEnd = data.offer_ends_at ?? campaignEnd;
  const countdownOn =
    offerOn &&
    cfg.countdown.enabled &&
    (cfg.countdown.mode === "evergreen" || (countdownEnd !== null && Date.parse(countdownEnd) > now));
  const offerText = offerOn ? data.offer_text : null;

  const topBanners = bannersAt(cfg, "top", now);
  const midBanners = bannersAt(cfg, "after_hero", now);
  // Exactly one picture is loaded early: the first one down the page.
  const early = topBanners.some((b) => b.image_path)
    ? "top"
    : midBanners.some((b) => b.image_path)
      ? "after_hero"
      : shown[0]?.type === "media" && !video
        ? "media"
        : null;

  const bannerRow = (list: LandingBanner[], position?: string) =>
    list.length ? (
      <div className={cn("mx-auto w-full space-y-3 px-4", WIDTH_CLASS[theme.width])}>
        {list.map((b, i) => (
          <LandingBannerCard
            key={b.id}
            banner={b}
            slug={data.slug}
            now={now}
            early={i === 0 && early === position}
            texts={cfg.texts}
          />
        ))}
      </div>
    ) : null;

  /** Heading, subtitle and description of a section. A blank one leaves nothing behind. */
  const head = (key: string, title: ReactNode, s: LayoutSection, start = false) =>
    title || s.subtitle || s.body_html ? (
      <div className={cn("lp-text space-y-2 text-center", start && "text-start")}>
        {title ? (
          <h2 data-lp={key} data-part="title" className={cn(H2, start && "text-start")}>
            {title}
          </h2>
        ) : null}
        {s.subtitle ? (
          <p data-lp="custom_body" data-part="subtitle" className="lp-text text-sm sm:text-base">
            {s.subtitle}
          </p>
        ) : null}
        {s.body_html ? (
          <div
            data-lp="custom_body"
            data-part="body"
            className={cn("lp-text text-sm leading-relaxed sm:text-base", (start || s.type === "text") && "text-start")}
          >
            <RichTextView html={s.body_html} />
          </div>
        ) : null}
      </div>
    ) : null;
  /** The section's own button. Without a text there is none; without a link it goes to the order form. */
  const foot = (s: LayoutSection, start = false) => {
    if (!s.button_label) return null;
    const href = s.button_url || "#order";
    return (
      <div className={cn("lp-actions flex justify-center pt-1", start && "justify-start")}>
        <a
          href={href}
          {...external(href)}
          data-lp="cta"
          data-part="button"
          className="lp-btn inline-flex min-h-11 items-center gap-2 rounded-xl px-7 py-1.5 text-sm font-bold shadow-xs sm:text-base"
          style={buttonStyle(s.style)}
        >
          {s.button_label}
        </a>
      </div>
    );
  };

  const render = (s: LayoutSection): ReactNode => {
    // A section with its own background is its own frame, so it drops the white card.
    const plain = hasBackground(s.style);
    const frame = plain ? "" : `rounded-2xl ${CARD} shadow-sm`;
    const frameStyle = plain ? undefined : cardStyle;
    switch (s.type) {
      case "media":
        return video || heroImg ? (
          <div className="space-y-8 sm:space-y-10">
            {head("custom_title", s.title, s)}
            {video ? (
              <div className={`overflow-hidden rounded-2xl bg-black shadow-lg ${CARD}`}>
                <iframe
                  src={video}
                  title={`${productName} video`}
                  className="aspect-video w-full"
                  loading="lazy"
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              </div>
            ) : null}
            {heroImg ? (
              <div className={`relative overflow-hidden rounded-2xl shadow-md ${CARD}`} style={cardStyle}>
                <div className="lp-media relative aspect-[16/9] w-full">
                  <Image
                    src={heroImg}
                    alt={productName}
                    fill
                    priority={early === "media"}
                    sizes="(min-width: 1024px) 1024px, 100vw"
                    className="object-contain"
                  />
                </div>
              </div>
            ) : null}
            {foot(s)}
          </div>
        ) : null;

      case "trust":
        return cfg.trust.enabled && cfg.trust.items.length ? (
          <div className="space-y-4">
            {head("custom_title", s.title, s)}
            <ul className="lp-grid grid grid-cols-1 gap-3 sm:grid-cols-3">
              {cfg.trust.items.map((item, i) => (
                <li
                  key={`${item.title}-${i}`}
                  className={`flex items-center gap-3 rounded-xl p-4 shadow-xs ${CARD}`}
                  style={cardStyle}
                >
                  <span
                    className="grid size-10 shrink-0 place-items-center rounded-lg"
                    style={{ backgroundColor: `${theme.accent_color}15`, color: theme.accent_color }}
                  >
                    <LandingIcon name={item.icon} className="size-5" />
                  </span>
                  <div className="min-w-0">
                    <p data-part="item" className="text-sm font-bold">
                      {item.title}
                    </p>
                    {item.subtitle ? (
                      <p data-part="item_text" className="text-xs" style={muted}>
                        {item.subtitle}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {foot(s)}
          </div>
        ) : null;

      case "features":
        return cfg.features.items.length ? (
          <div className={cn("space-y-5", frame, !plain && "p-5 sm:p-8")} style={frameStyle}>
            {head("features_title", cfg.features.title_html && <RichTextView html={cfg.features.title_html} />, s)}
            <ul className="lp-grid grid gap-3.5 sm:grid-cols-2">
              {cfg.features.items.map((f) => (
                <li
                  key={f.id}
                  className={`flex items-start gap-3 rounded-xl p-3.5 ${CARD}`}
                  style={{ backgroundColor: plain ? "var(--lp-card)" : "var(--lp-bg)", color: "var(--lp-text)" }}
                >
                  {f.icon === "none" ? null : f.icon === "tick" ? (
                    <span aria-hidden className="mt-0.5 shrink-0 text-xl leading-8">
                      ✅
                    </span>
                  ) : (
                    <span
                      className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg text-white"
                      style={{ backgroundColor: theme.accent_color }}
                    >
                      <LandingIcon name={f.icon} className="size-4" />
                    </span>
                  )}
                  <div className="min-w-0 space-y-0.5">
                    <p data-lp="features_item" data-part="item" className="text-sm font-semibold sm:text-base">
                      {f.title}
                    </p>
                    {f.description ? (
                      <p data-part="item_text" className="text-xs leading-relaxed sm:text-sm" style={muted}>
                        {f.description}
                      </p>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
            {foot(s)}
          </div>
        ) : null;

      case "showcase":
        return showcase.length ? (
          <div className="space-y-4">
            {head("showcase_title", cfg.showcase.title_html && <RichTextView html={cfg.showcase.title_html} />, s)}
            <ShowcaseGallery images={showcase} cardBg={theme.card_bg_color} zoom={cfg.showcase.zoom} />
            {foot(s)}
          </div>
        ) : null;

      case "description":
        return description ? (
          <div className={cn("space-y-3", frame, !plain && "p-5 sm:p-6")} style={frameStyle}>
            {head("custom_title", s.title, s)}
            <div data-lp="description" className="lp-text text-sm leading-relaxed whitespace-pre-line sm:text-base">
              {description}
            </div>
            {foot(s)}
          </div>
        ) : null;

      case "reviews": {
        const list = ownReviews.length
          ? ownReviews.map((r) => ({
              id: r.id,
              rating: r.rating,
              text: r.text,
              by: r.name,
              verified: false,
              photo: r.image_path ? mediaUrl(r.image_path, "site-media") : null,
              date: null as string | null,
            }))
          : data.show_reviews
            ? reviews.slice(0, 6).map((r) => ({
                id: r.id,
                rating: r.rating,
                text: r.body ?? "",
                by: r.author,
                verified: r.is_verified,
                photo: null,
                date: bnDate(r.created_at),
              }))
            : [];
        return list.length ? (
          <div className="space-y-4">
            {head("reviews_title", s.title, s)}
            <ul className="lp-grid grid gap-3 sm:grid-cols-2">
              {list.map((r) => (
                <li key={r.id} className={`rounded-xl p-4 text-sm shadow-xs ${CARD}`} style={cardStyle}>
                  <div className="flex items-center justify-between">
                    <Rating value={r.rating} count={1} className="[&>.tabular]:hidden" />
                    {r.date ? (
                      <span className="text-xs" style={muted}>
                        {r.date}
                      </span>
                    ) : null}
                  </div>
                  {r.text ? (
                    <p data-part="item_text" className="mt-2 whitespace-pre-line">
                      {r.text}
                    </p>
                  ) : null}
                  <div className="mt-3 flex items-center gap-2">
                    {r.photo ? (
                      <Image src={r.photo} alt="" width={32} height={32} className="size-8 rounded-full object-cover" />
                    ) : null}
                    <p data-part="item" className="text-xs" style={muted}>
                      {r.by}
                      {r.verified && verified ? (
                        <>
                          {" • "}
                          <span data-lp="review_verified">{verified}</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            {foot(s)}
          </div>
        ) : null;
      }

      case "order":
        return (
          <div
            className="lp-card rounded-2xl border-2 p-4 shadow-lg sm:p-7"
            style={{ ...cardStyle, borderColor: theme.accent_color }}
          >
            {s.title || s.subtitle || s.body_html ? (
              <div className="lp-text mb-5 space-y-1 text-center [[data-lp-ordered]_&]:hidden">
                {s.title ? (
                  <h2
                    data-lp="order_title"
                    data-part="title"
                    className="font-display text-2xl font-extrabold sm:text-3xl"
                  >
                    {s.title}
                  </h2>
                ) : null}
                {s.subtitle ? (
                  <p data-part="subtitle" className="text-sm" style={muted}>
                    {s.subtitle}
                  </p>
                ) : null}
                {s.body_html ? (
                  <div data-part="body" className="text-sm leading-relaxed">
                    <RichTextView html={s.body_html} />
                  </div>
                ) : null}
              </div>
            ) : null}
            {order}
          </div>
        );

      case "faq": {
        const faqs = data.faqs.filter((f) => f.enabled !== false && f.q && f.a);
        return faqs.length ? (
          <div className="space-y-3">
            {head("faq_title", s.title, s)}
            <div className="space-y-2">
              {faqs.map((f, i) => (
                <details key={i} className={`rounded-xl p-4 shadow-xs ${CARD}`} style={cardStyle}>
                  <summary data-lp="faq_item" data-part="item" className="cursor-pointer font-semibold">
                    {f.q}
                  </summary>
                  <p data-part="item_text" className="mt-2 text-sm leading-relaxed whitespace-pre-line" style={muted}>
                    {f.a}
                  </p>
                </details>
              ))}
            </div>
            {foot(s)}
          </div>
        ) : null;
      }

      case "products": {
        const list = blocks[s.id] ?? [];
        return list.length ? (
          <div className="space-y-4">
            {head("custom_title", s.title, s)}
            <ul className="lp-grid grid grid-cols-2 gap-2 text-foreground sm:grid-cols-3 sm:gap-3 lg:grid-cols-4">
              {list.map((p) => (
                <li key={p.id} data-lp="card">
                  <ProductCard product={toCardData(p)} />
                </li>
              ))}
            </ul>
            {foot(s)}
          </div>
        ) : null;
      }

      case "text": {
        return s.title || s.subtitle || s.body_html || s.button_label ? (
          <div className={cn("space-y-3", frame, !plain && "p-5 sm:p-8")} style={frameStyle}>
            {head("custom_title", s.title, s)}
            {foot(s)}
          </div>
        ) : null;
      }

      case "image": {
        const src = mediaUrl(s.image_path, "site-media");
        if (!src) return null;
        const full = s.variant === "full";
        // Edge to edge, the texts keep the page's own width.
        const inner = full ? cn("mx-auto w-full px-4", WIDTH_CLASS[theme.width]) : undefined;
        const img = (
          <Image
            src={src}
            alt={s.image_alt || ""}
            width={s.image_w ?? 1200}
            height={s.image_h ?? 675}
            sizes={full ? "100vw" : "(min-width: 1024px) 1024px, 100vw"}
            className={cn("lp-media h-auto w-full", !full && `rounded-2xl shadow-sm ${CARD}`)}
          />
        );
        return (
          <div className="space-y-4">
            <div className={inner}>{head("custom_title", s.title, s)}</div>
            {s.button_url ? (
              <a
                href={s.button_url}
                {...external(s.button_url)}
                aria-label={s.image_alt || "Open link"}
                className="block"
              >
                {img}
              </a>
            ) : (
              img
            )}
            <div className={inner}>{foot(s)}</div>
          </div>
        );
      }

      case "specs":
      case "box":
      case "steps":
      case "compare":
      case "cards": {
        const list = sectionItems(s, theme.accent_color);
        return list ? (
          <div className="space-y-5">
            {head("custom_title", s.title, s)}
            {list}
            {foot(s)}
          </div>
        ) : null;
      }

      case "video":
        return s.video_url ? (
          <div className="space-y-5">
            {head("custom_title", s.title, s)}
            <LandingVideo url={s.video_url} title={s.title || `${productName} video`} />
            {foot(s)}
          </div>
        ) : null;

      case "split": {
        const src = mediaUrl(s.image_path, "site-media");
        const pic = s.video_url ? (
          <LandingVideo url={s.video_url} title={s.title || `${productName} video`} />
        ) : src ? (
          <Image
            src={src}
            alt={s.image_alt || ""}
            width={s.image_w ?? 1000}
            height={s.image_h ?? 750}
            sizes="(min-width: 1024px) 512px, (min-width: 640px) 50vw, 100vw"
            className={`lp-media h-auto w-full rounded-2xl shadow-sm ${CARD}`}
          />
        ) : null;
        const words = s.title || s.subtitle || s.body_html || s.button_label;
        return pic || words ? (
          <div>
            <div className={cn("lp-grid grid items-center gap-5 sm:gap-8", pic && words && "sm:grid-cols-2")}>
              {pic ? <div className={cn("min-w-0", s.variant === "right" && "sm:order-last")}>{pic}</div> : null}
              {words ? (
                <div className="min-w-0 space-y-4">
                  {head("custom_title", s.title, s, true)}
                  {foot(s, true)}
                </div>
              ) : null}
            </div>
          </div>
        ) : null;
      }
      default:
        return null;
    }
  };

  const hero = cfg.hero;
  /** Only buttons in the order bar: they take its whole width. */
  const bare = !cfg.bar.show_name && !(cfg.bar.show_price && headlinePrice !== null);
  const heroSection = { id: HERO_ID, type: "hero" as const, style: hero.style };
  const heroMuted = hero.style.text_color ?? theme.muted_color;
  const heroHref = hero.button_url || "#order";
  const typoCss = landingTypographyCss(cfg.typography, styledSections(cfg, shown));

  return (
    <div
      lang={langOf([cfg.hero.title_html, cfg.hero.subtitle_html].join(" "))}
      className={cn("lp-root flex min-h-dvh flex-col overflow-x-clip", fontClassName)}
      style={{ ...landingVars(theme), backgroundColor: theme.bg_color, color: theme.text_color } as CSSProperties}
    >
      <style>{`${landingStyleCss(theme, [heroSection, ...shown])}\n${typoCss}\n${landingCheckoutCss(cfg.checkout)}`}</style>
      {cfg.header.show_topper && cfg.header.topper_message ? (
        <aside
          aria-label="Announcement"
          data-lp="topper"
          className="relative overflow-hidden py-2 text-center text-xs font-semibold sm:text-sm"
          style={{ backgroundColor: cfg.header.topper_bg, color: cfg.header.topper_text }}
        >
          {/* Moves like the shop's announcement bar. The second run makes the loop seamless; without motion only one shows. */}
          <div className="announcement-track flex w-max motion-reduce:w-auto" style={{ animationDuration: "20s" }}>
            <span className="min-w-[100vw] shrink-0 px-6 whitespace-nowrap motion-reduce:min-w-0 motion-reduce:flex-1 motion-reduce:shrink motion-reduce:whitespace-normal">
              {cfg.header.topper_message}
            </span>
            <span aria-hidden="true" className="min-w-[100vw] shrink-0 px-6 whitespace-nowrap motion-reduce:hidden">
              {cfg.header.topper_message}
            </span>
          </div>
          <TickerPause />
        </aside>
      ) : null}

      {cfg.header.show_logo || showCall ? (
        <header
          className="border-b border-[var(--lp-border)] backdrop-blur-sm"
          style={{ backgroundColor: `${theme.card_bg_color}F2` }}
        >
          <div className={cn("mx-auto flex h-14 items-center justify-between gap-3 px-4", WIDTH_CLASS[theme.width])}>
            {cfg.header.show_logo ? (
              <Link href="/" aria-label={`${brandName} home`}>
                {logo}
              </Link>
            ) : (
              <span />
            )}
            {showCall ? (
              <a
                href={`tel:${callPhone}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--lp-border)] px-3 py-1.5 text-xs font-semibold sm:text-sm"
                style={{ color: theme.accent_color, backgroundColor: theme.card_bg_color }}
              >
                <Phone className="size-3.5" aria-hidden />
                <span data-lp="call_button">{callText}</span>
              </a>
            ) : null}
          </div>
        </header>
      ) : null}

      <article
        className={cn(
          "w-full flex-1 py-6 sm:py-10",
          SPACING_CLASS[theme.spacing],
          cfg.sections.show_sticky_bar && "pb-24 sm:pb-10",
        )}
      >
        {bannerRow(topBanners, "top")}

        {hero.enabled ? (
          <SectionBox section={heroSection} theme={theme}>
            <div className="lp-text space-y-5 text-center">
              {cfg.hero.badge_text ? (
                <div className="lp-actions flex justify-center">
                  <span
                    data-lp="badge"
                    className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 text-xs font-bold tracking-wide shadow-xs sm:text-sm"
                    style={{
                      backgroundColor: `${theme.secondary_color ?? theme.accent_color}1A`,
                      color: "var(--lp-secondary)",
                    }}
                  >
                    <Flame className="size-3.5" aria-hidden />
                    {cfg.hero.badge_text}
                  </span>
                </div>
              ) : null}

              <h1
                data-lp="headline"
                className="font-display text-3xl leading-tight font-extrabold sm:text-4xl lg:text-5xl"
              >
                <RichTextView html={cfg.hero.title_html} fallback={data.headline} />
              </h1>

              {cfg.hero.subtitle_html || data.subheadline ? (
                <div
                  data-lp="subheadline"
                  className="mx-auto max-w-3xl text-base leading-relaxed sm:text-lg"
                  style={{ color: heroMuted }}
                >
                  <RichTextView html={cfg.hero.subtitle_html} fallback={data.subheadline} />
                </div>
              ) : null}

              {hero.description_html ? (
                <div data-part="body" className="mx-auto max-w-3xl text-sm leading-relaxed sm:text-base">
                  <RichTextView html={hero.description_html} />
                </div>
              ) : null}

              {product.rating_count > 0 ? (
                <div className="flex items-center justify-center gap-2 text-sm">
                  <Rating value={product.rating_avg} count={product.rating_count} className="text-sm" />
                  {ratingLabel ? (
                    <span data-lp="rating_label" style={muted}>
                      {ratingLabel}
                    </span>
                  ) : null}
                </div>
              ) : null}

              {offerText || countdownOn ? (
                <div
                  className="lp-card mx-auto flex max-w-2xl flex-col items-center gap-3 rounded-2xl border p-4 shadow-xs"
                  style={{ backgroundColor: theme.card_bg_color, borderColor: `${theme.accent_color}33` }}
                >
                  {offerText ? (
                    <p data-lp="offer" className="text-sm font-bold sm:text-base" style={{ color: theme.accent_color }}>
                      {offerText}
                    </p>
                  ) : null}
                  {countdownOn ? (
                    <LandingCountdown
                      mode={cfg.countdown.mode}
                      endsAt={countdownEnd}
                      evergreenHours={cfg.countdown.evergreen_hours}
                      storageKey={data.slug}
                      label={cfg.countdown.label}
                      texts={cfg.texts}
                      accentColor={theme.cta_bg_color}
                      textColor={theme.cta_text_color}
                    />
                  ) : null}
                </div>
              ) : null}

              {cfg.sections.show_stock_urgency && cfg.sections.urgency_text ? (
                <p data-lp="urgency" className="text-xs font-semibold text-amber-700 sm:text-sm">
                  {cfg.sections.urgency_text}
                </p>
              ) : null}

              {hero.show_button || (waHref && hero.whatsapp_label) ? (
                <div className="lp-actions flex flex-wrap items-center justify-center gap-3 pt-1">
                  {hero.show_button ? (
                    <a
                      href={heroHref}
                      {...external(heroHref)}
                      data-lp="cta"
                      data-part="button"
                      className="lp-btn inline-flex min-h-12 items-center gap-2 rounded-xl px-8 py-1.5 text-base font-bold shadow-md sm:min-h-13 sm:px-10 sm:text-lg"
                      style={buttonStyle(hero.style)}
                    >
                      <ShoppingBag className="size-5" aria-hidden />
                      <span>{data.cta_label}</span>
                      {heroHref === "#order" ? <ArrowDown className="size-4" aria-hidden /> : null}
                    </a>
                  ) : null}
                  {waHref && hero.whatsapp_label ? (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      data-lp="whatsapp"
                      className="lp-btn inline-flex h-12 items-center gap-2 rounded-xl bg-[#15803D] px-6 text-base font-bold text-white shadow-md sm:h-13"
                    >
                      <MessageCircle className="size-5" aria-hidden />
                      <span>{hero.whatsapp_label}</span>
                    </a>
                  ) : null}
                </div>
              ) : null}
            </div>
          </SectionBox>
        ) : (
          <h1 className="sr-only">{stripRichText(hero.title_html) || data.headline}</h1>
        )}

        {bannerRow(midBanners, "after_hero")}

        {shown.map((s) => {
          const node = render(s);
          if (!node) return null;
          const box = (
            <SectionBox key={s.id} section={s} theme={theme}>
              {node}
            </SectionBox>
          );
          if (s.type !== "order") return box;
          const before = bannerRow(bannersAt(cfg, "before_order", now));
          return before ? (
            <div key={s.id} className={SPACING_CLASS[theme.spacing]}>
              {before}
              {box}
            </div>
          ) : (
            box
          );
        })}
      </article>

      {cfg.footer.show ? (
        <footer
          data-lp="footer"
          className="border-t border-[var(--lp-border)] px-4 py-6 text-center text-xs"
          style={{ backgroundColor: theme.card_bg_color, color: theme.muted_color }}
        >
          {cfg.footer.custom_text ? (
            <p className="mx-auto mb-2 max-w-2xl text-sm whitespace-pre-line" style={{ color: theme.text_color }}>
              {cfg.footer.custom_text}
            </p>
          ) : null}
          {copyright || policies.length ? (
            <p>
              {copyright ? <span data-lp="footer_copy">{copyright}</span> : null}
              {policies.map(([key, href], i) => (
                <Fragment key={key}>
                  {i ? " | " : " "}
                  <Link href={href} data-lp={key} className="underline">
                    {textOf(cfg.texts, key)}
                  </Link>
                </Fragment>
              ))}
            </p>
          ) : null}
        </footer>
      ) : null}

      {cfg.sections.show_sticky_bar ? (
        <div
          className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-2 border-t border-[var(--lp-border)] px-3 py-2.5 shadow-[0_-4px_16px_rgba(0,0,0,0.08)] sm:hidden [[data-lp-ordered]_&]:hidden"
          style={{ backgroundColor: theme.card_bg_color }}
        >
          <div className="min-w-0">
            {cfg.bar.show_name ? (
              <p data-lp="bar_name" className="text-[11px] leading-tight break-words" style={muted}>
                {productName}
              </p>
            ) : null}
            {cfg.bar.show_price && headlinePrice !== null ? (
              <p className="lp-price text-base leading-tight font-extrabold">{formatBDT(headlinePrice)}</p>
            ) : null}
          </div>
          <div className={cn("flex shrink-0 items-center gap-2", bare && "flex-1")}>
            {waHref && cfg.bar.show_whatsapp ? (
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Order on WhatsApp"
                className="grid size-11 shrink-0 place-items-center rounded-lg bg-[#15803D] text-white"
              >
                <MessageCircle className="size-5" aria-hidden />
              </a>
            ) : null}
            {barButton ? (
              <a
                href="#order"
                data-lp="cta"
                className={cn(
                  "lp-btn inline-flex h-11 items-center justify-center rounded-lg px-4 text-sm font-bold shadow-xs",
                  bare && "flex-1",
                )}
                style={cta}
              >
                <span data-lp="bar_button">{barButton}</span>
              </a>
            ) : null}
          </div>
        </div>
      ) : null}

      {waHref && cfg.bar.whatsapp_float !== "off" ? (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          data-wa-float=""
          className={cn(
            "fixed z-30 grid size-14 place-items-center rounded-full bg-[#15803D] text-white shadow-lg sm:bottom-6",
            cfg.sections.show_sticky_bar ? "bottom-20" : "bottom-5",
            cfg.bar.whatsapp_float === "left" ? "left-4" : "right-4",
          )}
        >
          <MessageCircle className="size-7" aria-hidden />
        </a>
      ) : null}
    </div>
  );
}
