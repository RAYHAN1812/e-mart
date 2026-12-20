"use client";
import { Flame, MessageCircle, Monitor, Phone, Play, ShoppingBag, Smartphone, Truck } from "lucide-react";
import { useState } from "react";
import { LandingIcon } from "@/components/landing/landing-icons";
import { RichTextView } from "@/components/landing/rich-text-view";
import type { LandingConfig } from "@/lib/landing/config";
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

export function LandingLivePreview({
  brandName,
  brandPhone,
  product,
  config,
  ctaLabel,
  offerText,
  heroImagePath,
  videoUrl,
}: {
  brandName: string;
  brandPhone?: string | null;
  product?: PreviewProduct | null;
  config: LandingConfig;
  ctaLabel: string;
  offerText: string;
  heroImagePath: string;
  videoUrl: string;
}) {
  const [viewport, setViewport] = useState<"mobile" | "desktop">("mobile");
  const bannerUrl = mediaUrl(heroImagePath, "site-media") ?? mediaUrl(product?.image_path);
  const callPhone = config.header.call_phone || brandPhone || "";
  const firstVariant = product?.variants[0];
  const showcaseThumbs = config.showcase.images
    .map((img) => ({ url: mediaUrl(img.path, "site-media"), alt: img.alt }))
    .filter((x): x is { url: string; alt: string } => Boolean(x.url));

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
        <div
          className={cn(
            "mx-auto overflow-hidden rounded-lg border border-black/15 shadow-md transition-all",
            viewport === "mobile" ? "max-w-[340px]" : "w-full",
          )}
          style={{
            backgroundColor: config.theme.bg_color,
            color: config.theme.text_color,
          }}
        >
          {/* Topper Message */}
          {config.header.topper_message ? (
            <div
              className="px-2.5 py-1.5 text-center text-[10px] font-semibold"
              style={{
                backgroundColor: config.header.topper_bg || config.theme.accent_color,
                color: config.header.topper_text || "#FFFFFF",
              }}
            >
              {config.header.topper_message}
            </div>
          ) : null}

          {/* Header */}
          {config.header.show_logo || (config.header.show_call_button && callPhone) ? (
            <div
              className="flex items-center justify-between border-b border-black/10 px-3 py-2"
              style={{ backgroundColor: config.theme.card_bg_color }}
            >
              {config.header.show_logo ? (
                <span className="text-xs font-extrabold tracking-tight" style={{ color: config.theme.accent_color }}>
                  {brandName}
                </span>
              ) : (
                <span />
              )}
              {config.header.show_call_button && callPhone ? (
                <span
                  className="inline-flex items-center gap-1 rounded-full border border-black/10 px-2 py-0.5 text-[10px] font-semibold"
                  style={{ color: config.theme.accent_color }}
                >
                  <Phone className="size-2.5" />
                  {callPhone}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-3 p-3.5 text-center">
            {/* Hero Badge */}
            {config.hero.badge_text ? (
              <div className="flex justify-center">
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: `${config.theme.accent_color}1A`, color: config.theme.accent_color }}
                >
                  <Flame className="size-2.5" />
                  {config.hero.badge_text}
                </span>
              </div>
            ) : null}

            {/* Sample / Real Hero Title */}
            <h3 className="font-display text-base leading-snug font-extrabold">
              <RichTextView html={config.hero.title_html} fallback="Your Landing Page Title" />
            </h3>

            {/* Hero Subtitle */}
            {config.hero.subtitle_html ? (
              <p className="text-[11px] leading-relaxed" style={{ color: config.theme.muted_color }}>
                <RichTextView html={config.hero.subtitle_html} />
              </p>
            ) : (
              <p className="text-[11px]" style={{ color: config.theme.muted_color }}>
                Sample subtitle appears here with your formatting and colors.
              </p>
            )}

            {/* Offer + Countdown Preview */}
            {offerText || config.countdown.enabled ? (
              <div
                className="space-y-1.5 rounded-lg border p-2"
                style={{
                  backgroundColor: config.theme.card_bg_color,
                  borderColor: `${config.theme.accent_color}33`,
                }}
              >
                {offerText ? (
                  <p className="text-[10px] font-bold" style={{ color: config.theme.accent_color }}>
                    {offerText}
                  </p>
                ) : null}
                {config.countdown.enabled ? (
                  <div className="flex items-center justify-center gap-1">
                    {config.countdown.label ? (
                      <span className="mr-1 text-[9px] font-semibold opacity-75">{config.countdown.label}</span>
                    ) : null}
                    {["05", "18", "42"].map((n, i) => (
                      <span key={i} className="flex items-center gap-1">
                        {i > 0 ? <span className="text-[10px] opacity-50">:</span> : null}
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-bold tabular-nums"
                          style={{
                            backgroundColor: config.theme.cta_bg_color,
                            color: config.theme.cta_text_color,
                          }}
                        >
                          {n}
                        </span>
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* CTAs */}
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span
                className="inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold shadow-sm"
                style={{ backgroundColor: config.theme.cta_bg_color, color: config.theme.cta_text_color }}
              >
                <ShoppingBag className="size-3.5" />
                {ctaLabel || "এখনই অর্ডার করুন"}
              </span>
              {config.hero.whatsapp_phone ? (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#16A34A] px-3 py-2 text-xs font-bold text-white shadow-sm">
                  <MessageCircle className="size-3.5" />
                  {config.hero.whatsapp_label || "WhatsApp"}
                </span>
              ) : null}
            </div>

            {/* Media Preview */}
            {config.sections.show_media && (videoUrl || bannerUrl) ? (
              <div className="space-y-2">
                {videoUrl ? (
                  <div className="flex aspect-video w-full flex-col items-center justify-center rounded-lg bg-zinc-900 text-white">
                    <span className="grid size-8 place-items-center rounded-full bg-red-600">
                      <Play className="size-3.5 fill-current" />
                    </span>
                    <span className="mt-1 text-[9px] opacity-80">
                      {config.hero.video_autoplay_muted ? "Video • Autoplay Muted" : "Video Embed"}
                    </span>
                  </div>
                ) : null}
                {bannerUrl ? (
                  <div
                    className="overflow-hidden rounded-lg border border-black/10"
                    style={{ backgroundColor: config.theme.card_bg_color }}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={bannerUrl} alt="Banner preview" className="aspect-[16/9] w-full object-contain" />
                  </div>
                ) : null}
              </div>
            ) : null}

            {/* Features Preview */}
            {config.sections.show_features && config.features.items.length > 0 ? (
              <div
                className="space-y-2 rounded-lg border border-black/10 p-2.5 text-left"
                style={{ backgroundColor: config.theme.card_bg_color }}
              >
                <p className="text-center text-xs font-bold">
                  <RichTextView html={config.features.title_html} fallback="কেন এই পণ্যটি নিবেন?" />
                </p>
                <div className="grid gap-1.5">
                  {config.features.items.slice(0, 4).map((f) => (
                    <div key={f.id} className="flex items-center gap-2 text-[10px]">
                      <span
                        className="grid size-5 shrink-0 place-items-center rounded text-white"
                        style={{ backgroundColor: config.theme.accent_color }}
                      >
                        <LandingIcon name={f.icon} className="size-3" />
                      </span>
                      <span className="truncate font-medium">{f.title}</span>
                    </div>
                  ))}
                  {config.features.items.length > 4 ? (
                    <p className="text-center text-[9px] opacity-60">
                      +{config.features.items.length - 4} more features
                    </p>
                  ) : null}
                </div>
              </div>
            ) : null}

            {/* Showcase Preview */}
            {config.sections.show_showcase && showcaseThumbs.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-bold">
                  <RichTextView html={config.showcase.title_html} fallback="Product Showcase" />
                </p>
                <div className="grid grid-cols-3 gap-1">
                  {showcaseThumbs.slice(0, 6).map((img, i) => (
                    <div
                      key={i}
                      className="aspect-square overflow-hidden rounded border border-black/10"
                      style={{ backgroundColor: config.theme.card_bg_color }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={img.url} alt={img.alt || ""} className="size-full object-contain p-0.5" />
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Pricing Preview */}
            <div
              className="space-y-1.5 rounded-lg border-2 p-2.5 text-left"
              style={{
                backgroundColor: config.theme.card_bg_color,
                borderColor: config.theme.accent_color,
              }}
            >
              <p className="text-center text-[10px] font-bold">
                {config.pricing.mode === "pax" ? config.pricing.section_title || "Choose Package" : "Regular Price"}
              </p>
              {config.pricing.mode === "pax" && config.pricing.tiers.some((t) => t.enabled !== false) ? (
                <div className="grid gap-1">
                  {config.pricing.tiers
                    .filter((t) => t.enabled !== false)
                    .slice(0, 3)
                    .map((t) => {
                      const matched =
                        (t.variant_id ? product?.variants.find((v) => v.id === t.variant_id) : null) ?? firstVariant;
                      return (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded border px-2 py-1 text-[10px]"
                          style={
                            t.is_default
                              ? {
                                  borderColor: config.theme.accent_color,
                                  backgroundColor: `${config.theme.accent_color}0D`,
                                }
                              : undefined
                          }
                        >
                          <div className="flex items-center gap-1.5 truncate">
                            <span className="font-semibold">{t.label}</span>
                            {t.free_delivery_badge ? <Truck className="size-2.5 text-emerald-700" /> : null}
                          </div>
                          <span className="font-bold text-sale">
                            {matched ? formatBDT(matched.price * Math.max(1, t.quantity)) : `×${t.quantity}`}
                          </span>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <p className="text-center text-sm font-extrabold text-sale">
                  {firstVariant ? formatBDT(firstVariant.price) : "৳ 1,250"}
                </p>
              )}
            </div>
          </div>

          {/* Footer Preview */}
          {config.footer.show ? (
            <div
              className="border-t border-black/10 px-3 py-2 text-center text-[9px]"
              style={{ backgroundColor: config.theme.card_bg_color, color: config.theme.muted_color }}
            >
              {config.footer.custom_text ? <p className="mb-0.5 truncate">{config.footer.custom_text}</p> : null}
              <p>© {brandName}</p>
            </div>
          ) : null}

          {/* Mobile Sticky Bar Preview */}
          {viewport === "mobile" && config.sections.show_sticky_bar ? (
            <div
              className="flex items-center justify-between border-t border-black/10 px-2.5 py-1.5"
              style={{ backgroundColor: config.theme.card_bg_color }}
            >
              <span className="text-[10px] font-bold text-sale">
                {firstVariant ? formatBDT(firstVariant.price) : "৳ —"}
              </span>
              <span
                className="rounded px-2.5 py-1 text-[10px] font-bold"
                style={{ backgroundColor: config.theme.cta_bg_color, color: config.theme.cta_text_color }}
              >
                {ctaLabel || "এখনই অর্ডার করুন"}
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
