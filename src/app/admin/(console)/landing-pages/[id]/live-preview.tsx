"use client";
import { Flame, MessageCircle, Monitor, Phone, Play, ShoppingBag, Smartphone, Truck } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { LandingIcon } from "@/components/landing/landing-icons";
import { RichTextView } from "@/components/landing/rich-text-view";
import type { LandingBanner, LandingConfig, LayoutSection } from "@/lib/landing/config";
import { bannerCountdown, bannerLive, currentTimeMs, resolveLayout, sectionOn } from "@/lib/landing/layout";
import { landingTypographyCss } from "@/lib/landing/typography";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

export type PreviewProduct = {
  id: string;
  name: string;
  slug: string;
  image_path: string | null;
  variants: { id: string; title: string; price: number; compare_at_price: number | null; free_delivery: boolean }[];
};

/** The page is drawn at a real phone / laptop width and scaled to fit, so font sizes are the real sizes. */
const FRAME_WIDTH = { mobile: 390, desktop: 1024 } as const;

export function LandingLivePreview({
  brandName,
  brandPhone,
  product,
  config,
  ctaLabel,
  offerText,
  heroImagePath,
  videoUrl,
  fontClassName = "",
}: {
  brandName: string;
  brandPhone?: string | null;
  product?: PreviewProduct | null;
  config: LandingConfig;
  ctaLabel: string;
  offerText: string;
  heroImagePath: string;
  videoUrl: string;
  /** Font variable classes for every landing font, so a chosen font shows before saving. */
  fontClassName?: string;
}) {
  const [viewport, setViewport] = useState<"mobile" | "desktop">("mobile");
  const [now] = useState(() => currentTimeMs());
  const outer = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [avail, setAvail] = useState(0);
  const [innerH, setInnerH] = useState(0);
  useEffect(() => {
    const a = outer.current;
    const b = inner.current;
    if (!a || !b) return;
    const ro = new ResizeObserver(() => {
      setAvail(a.clientWidth);
      setInnerH(b.offsetHeight);
    });
    ro.observe(a);
    ro.observe(b);
    return () => ro.disconnect();
  }, [viewport]);

  const m = viewport === "mobile";
  const W = FRAME_WIDTH[viewport];
  const scale = avail ? Math.min(1, avail / W) : 1;
  const bannerUrl = mediaUrl(heroImagePath, "site-media") ?? mediaUrl(product?.image_path);
  const callPhone = config.header.call_phone || brandPhone || "";
  const firstVariant = product?.variants[0];
  const showcaseThumbs = config.showcase.images
    .map((img) => ({ url: mediaUrl(img.path, "site-media"), alt: img.alt }))
    .filter((x): x is { url: string; alt: string } => Boolean(x.url));
  const layout = resolveLayout(config);
  const typoCss = landingTypographyCss(config.typography, ".lp-preview", viewport);

  const bannerRow = (pos: LandingBanner["position"]) => {
    const list = config.banners.items.filter(
      (b) =>
        b.enabled &&
        b.image_path &&
        b.position === pos &&
        (b.device === "all" || b.device === (m ? "mobile" : "desktop")),
    );
    if (!list.length) return null;
    return (
      <div className="space-y-2">
        {list.map((b) => {
          const src = mediaUrl(b.image_path, "site-media");
          if (!src) return null;
          const live = bannerLive(b, now);
          const cd = live ? bannerCountdown(b, now) : null;
          return (
            <div key={b.id} data-preview-banner={b.id} className={live ? "" : "opacity-50"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt={b.alt || ""} className="h-auto w-full rounded-2xl border border-black/10" />
              {!live ? (
                <p className="mt-1 text-center text-xs font-semibold text-amber-700">
                  Not showing right now (off, scheduled or ended)
                </p>
              ) : null}
              {cd ? (
                <div className="mt-2 flex items-center justify-center gap-1.5" data-preview-banner-countdown={b.id}>
                  <span className="text-xs font-semibold opacity-75">{cd.label || "অফার শেষ হতে বাকি"}</span>
                  {["05", "18", "42"].map((n, i) => (
                    <span
                      key={i}
                      className="rounded px-2 py-1 text-sm font-bold tabular-nums"
                      style={{ backgroundColor: config.theme.cta_bg_color, color: config.theme.cta_text_color }}
                    >
                      {n}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    );
  };

  const card = { backgroundColor: config.theme.card_bg_color };
  const h2 = cn("text-center font-display font-bold", m ? "text-2xl" : "text-3xl");

  const section = (s: LayoutSection): ReactNode => {
    switch (s.type) {
      case "media":
        return videoUrl || bannerUrl ? (
          <div className="space-y-3">
            {videoUrl ? (
              <div className="flex aspect-video w-full flex-col items-center justify-center rounded-2xl bg-zinc-900 text-white">
                <span className="grid size-12 place-items-center rounded-full bg-red-600">
                  <Play className="size-5 fill-current" />
                </span>
                <span className="mt-2 text-xs opacity-80">
                  {config.hero.video_autoplay_muted ? "Video • Autoplay Muted" : "Video Embed"}
                </span>
              </div>
            ) : null}
            {bannerUrl ? (
              <div className="overflow-hidden rounded-2xl border border-black/10" style={card}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={bannerUrl} alt="Banner preview" className="aspect-[16/9] w-full object-contain" />
              </div>
            ) : null}
          </div>
        ) : null;
      case "features":
        return config.features.items.length ? (
          <section className="space-y-4 rounded-2xl border border-black/10 p-5" style={card}>
            <h2 data-lp="features_title" className={h2}>
              <RichTextView html={config.features.title_html} fallback="কেন এই পণ্যটি নিবেন?" />
            </h2>
            <div className={cn("grid gap-3", m ? "" : "grid-cols-2")}>
              {config.features.items.map((f) => (
                <div key={f.id} className="flex items-center gap-3 text-sm">
                  <span
                    className="grid size-9 shrink-0 place-items-center rounded-lg text-white"
                    style={{ backgroundColor: config.theme.accent_color }}
                  >
                    <LandingIcon name={f.icon} className="size-5" />
                  </span>
                  <span data-lp="features_item" className="font-semibold">
                    {f.title}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ) : null;
      case "showcase":
        return showcaseThumbs.length ? (
          <section className="space-y-3">
            <h2 data-lp="showcase_title" className={h2}>
              <RichTextView html={config.showcase.title_html} fallback="Product Showcase" />
            </h2>
            <div className={cn("grid gap-2", m ? "grid-cols-2" : "grid-cols-3")}>
              {showcaseThumbs.map((img, i) => (
                <div key={i} className="aspect-square overflow-hidden rounded-xl border border-black/10" style={card}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={img.url} alt={img.alt || ""} className="size-full object-contain p-1" />
                </div>
              ))}
            </div>
          </section>
        ) : null;
      case "trust":
        return (
          <section className="rounded-2xl border border-dashed border-black/20 p-3 text-center text-xs opacity-70">
            Trust badges
          </section>
        );
      case "description":
        return (
          <section
            data-lp="description"
            className={cn("rounded-2xl border border-black/10 p-5 leading-relaxed", m ? "text-sm" : "text-base")}
            style={card}
          >
            The product description from the product page appears here.
          </section>
        );
      case "reviews":
        return (
          <section className="space-y-3">
            <h2 data-lp="reviews_title" className={h2}>
              Customer reviews
            </h2>
            <p className="text-center text-xs opacity-70">Reviews added in the Customer Reviews card appear here.</p>
          </section>
        );
      case "faq":
        return (
          <section className="space-y-3">
            <h2 data-lp="faq_title" className={h2}>
              Frequently asked questions
            </h2>
            <div className="rounded-xl border border-black/10 p-4" style={card}>
              <p data-lp="faq_item" className="font-semibold">
                A sample question
              </p>
            </div>
          </section>
        );
      case "order":
        return (
          <section
            className="space-y-3 rounded-2xl border-2 p-5"
            style={{ ...card, borderColor: config.theme.accent_color }}
          >
            <h2 data-lp="order_title" className={cn("font-display font-extrabold", m ? "text-2xl" : "text-3xl")}>
              Fill in the form below to order
            </h2>
            {config.pricing.mode === "pax" && config.pricing.tiers.some((t) => t.enabled !== false) ? (
              <div className="grid gap-2">
                {config.pricing.tiers
                  .filter((t) => t.enabled !== false)
                  .map((t) => {
                    const matched =
                      (t.variant_id ? product?.variants.find((v) => v.id === t.variant_id) : null) ?? firstVariant;
                    return (
                      <div
                        key={t.id}
                        className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                        style={
                          t.is_default
                            ? {
                                borderColor: config.theme.accent_color,
                                backgroundColor: `${config.theme.accent_color}0D`,
                              }
                            : undefined
                        }
                      >
                        <span className="flex items-center gap-1.5 font-semibold">
                          {t.label}
                          {t.free_delivery_badge ? <Truck className="size-3.5 text-emerald-700" /> : null}
                        </span>
                        <span className="font-bold text-sale">
                          {matched ? formatBDT(matched.price * Math.max(1, t.quantity)) : `×${t.quantity}`}
                        </span>
                      </div>
                    );
                  })}
              </div>
            ) : (
              <p className="text-lg font-extrabold text-sale">
                {firstVariant ? formatBDT(firstVariant.price) : "৳ 1,250"}
              </p>
            )}
          </section>
        );
      case "text":
        return s.title || s.body_html || (s.button_label && s.button_url) ? (
          <section className="space-y-3 rounded-2xl border border-black/10 p-5" style={card}>
            {s.title ? (
              <h2 data-lp="custom_title" className={h2}>
                {s.title}
              </h2>
            ) : null}
            {s.body_html ? (
              <div data-lp="custom_body" className={m ? "text-sm" : "text-base"}>
                <RichTextView html={s.body_html} fallback="" />
              </div>
            ) : null}
            {s.button_label && s.button_url ? (
              <div className="flex justify-center">
                <span
                  data-lp="cta"
                  className="inline-flex h-11 items-center rounded-xl px-7 font-bold"
                  style={{ backgroundColor: config.theme.cta_bg_color, color: config.theme.cta_text_color }}
                >
                  {s.button_label}
                </span>
              </div>
            ) : null}
          </section>
        ) : null;
      case "image": {
        const src = mediaUrl(s.image_path, "site-media");
        return src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt={s.image_alt || ""} className="h-auto w-full rounded-2xl border border-black/10" />
        ) : null;
      }
      default:
        return null;
    }
  };

  return (
    <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
      <div className="flex items-center justify-between border-b bg-secondary/40 px-3 py-2">
        <div className="flex items-center gap-2">
          <span className="size-2 rounded-full bg-emerald-500" aria-hidden />
          <span className="text-xs font-semibold">Live Preview</span>
        </div>
        <div className="inline-flex rounded-md border bg-background p-0.5">
          <button
            type="button"
            onClick={() => setViewport("mobile")}
            aria-pressed={viewport === "mobile"}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors",
              viewport === "mobile"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Smartphone className="size-3" />
            Mobile
          </button>
          <button
            type="button"
            onClick={() => setViewport("desktop")}
            aria-pressed={viewport === "desktop"}
            className={cn(
              "inline-flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium transition-colors",
              viewport === "desktop"
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            <Monitor className="size-3" />
            Desktop
          </button>
        </div>
      </div>

      <div className="bg-muted/50 p-3">
        <style>{typoCss}</style>
        <div ref={outer} className="w-full" style={{ height: innerH ? innerH * scale : undefined }}>
          <div
            ref={inner}
            className={cn("lp-preview overflow-hidden rounded-lg border border-black/15 shadow-md", fontClassName)}
            style={{
              width: W,
              marginLeft: avail ? Math.max(0, (avail - W * scale) / 2) : 0,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
              backgroundColor: config.theme.bg_color,
              color: config.theme.text_color,
            }}
          >
            {config.header.topper_message ? (
              <div
                data-lp="topper"
                className="px-3 py-2 text-center text-sm font-semibold"
                style={{
                  backgroundColor: config.header.topper_bg || config.theme.accent_color,
                  color: config.header.topper_text || "#FFFFFF",
                }}
              >
                {config.header.topper_message}
              </div>
            ) : null}

            {config.header.show_logo || (config.header.show_call_button && callPhone) ? (
              <div className="flex items-center justify-between border-b border-black/10 px-4 py-3" style={card}>
                {config.header.show_logo ? (
                  <span
                    className="text-base font-extrabold tracking-tight"
                    style={{ color: config.theme.accent_color }}
                  >
                    {brandName}
                  </span>
                ) : (
                  <span />
                )}
                {config.header.show_call_button && callPhone ? (
                  <span
                    className="inline-flex items-center gap-1 rounded-full border border-black/10 px-3 py-1 text-sm font-semibold"
                    style={{ color: config.theme.accent_color }}
                  >
                    <Phone className="size-3.5" />
                    {callPhone}
                  </span>
                ) : null}
              </div>
            ) : null}

            <div className={cn("space-y-6", m ? "p-4" : "p-8")}>
              {bannerRow("top")}
              <section className="space-y-4 text-center">
                {config.hero.badge_text ? (
                  <div className="flex justify-center">
                    <span
                      data-lp="badge"
                      className={cn(
                        "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1 font-bold tracking-wide",
                        m ? "text-xs" : "text-sm",
                      )}
                      style={{ backgroundColor: `${config.theme.accent_color}1A`, color: config.theme.accent_color }}
                    >
                      <Flame className="size-3.5" />
                      {config.hero.badge_text}
                    </span>
                  </div>
                ) : null}

                <h1
                  data-lp="headline"
                  className={cn("font-display leading-tight font-extrabold", m ? "text-3xl" : "text-5xl")}
                >
                  <RichTextView html={config.hero.title_html} fallback="Your Landing Page Title" />
                </h1>

                <div
                  data-lp="subheadline"
                  className={cn("mx-auto max-w-3xl leading-relaxed", m ? "text-base" : "text-lg")}
                  style={{ color: config.theme.muted_color }}
                >
                  {config.hero.subtitle_html ? (
                    <RichTextView html={config.hero.subtitle_html} />
                  ) : (
                    "Sample subtitle appears here with your formatting and colors."
                  )}
                </div>

                {offerText || config.countdown.enabled ? (
                  <div
                    className="mx-auto flex max-w-2xl flex-col items-center gap-3 rounded-2xl border p-4"
                    style={{ ...card, borderColor: `${config.theme.accent_color}33` }}
                  >
                    {offerText ? (
                      <p
                        data-lp="offer"
                        className={cn("font-bold", m ? "text-sm" : "text-base")}
                        style={{ color: config.theme.accent_color }}
                      >
                        {offerText}
                      </p>
                    ) : null}
                    {config.countdown.enabled ? (
                      <div className="flex items-center justify-center gap-1.5">
                        {config.countdown.label ? (
                          <span className="mr-1 text-xs font-semibold opacity-75">{config.countdown.label}</span>
                        ) : null}
                        {["05", "18", "42"].map((n, i) => (
                          <span
                            key={i}
                            className="rounded px-2 py-1 text-sm font-bold tabular-nums"
                            style={{ backgroundColor: config.theme.cta_bg_color, color: config.theme.cta_text_color }}
                          >
                            {n}
                          </span>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <span
                    data-lp="cta"
                    className={cn(
                      "inline-flex items-center gap-2 rounded-xl font-bold shadow-md",
                      m ? "h-12 px-8 text-base" : "h-14 px-10 text-lg",
                    )}
                    style={{ backgroundColor: config.theme.cta_bg_color, color: config.theme.cta_text_color }}
                  >
                    <ShoppingBag className="size-5" />
                    {ctaLabel || "এখনই অর্ডার করুন"}
                  </span>
                  {config.hero.whatsapp_phone ? (
                    <span
                      className={cn(
                        "inline-flex items-center gap-2 rounded-xl bg-[#16A34A] px-6 font-bold text-white shadow-md",
                        m ? "h-12 text-base" : "h-14 text-lg",
                      )}
                    >
                      <MessageCircle className="size-5" />
                      {config.hero.whatsapp_label || "WhatsApp"}
                    </span>
                  ) : null}
                </div>
              </section>

              {bannerRow("after_hero")}

              {layout.map((s) =>
                sectionOn(config, s) ? (
                  <div key={s.id} data-preview-section={s.type}>
                    {s.type === "order" ? bannerRow("before_order") : null}
                    {section(s)}
                  </div>
                ) : null,
              )}
            </div>

            {config.footer.show ? (
              <div
                data-lp="footer"
                className="border-t border-black/10 px-4 py-5 text-center text-xs"
                style={{ ...card, color: config.theme.muted_color }}
              >
                {config.footer.custom_text ? <p className="mb-1">{config.footer.custom_text}</p> : null}
                <p>© {brandName}</p>
              </div>
            ) : null}

            {m && config.sections.show_sticky_bar ? (
              <div className="flex items-center justify-between border-t border-black/10 px-3 py-2" style={card}>
                <span className="text-sm font-bold text-sale">
                  {firstVariant ? formatBDT(firstVariant.price) : "৳ —"}
                </span>
                <span
                  className="rounded px-3 py-1.5 text-sm font-bold"
                  style={{ backgroundColor: config.theme.cta_bg_color, color: config.theme.cta_text_color }}
                >
                  {ctaLabel || "এখনই অর্ডার করুন"}
                </span>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}
