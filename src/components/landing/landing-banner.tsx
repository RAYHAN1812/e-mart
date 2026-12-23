import { getImageProps } from "next/image";
import type { ReactNode } from "react";
import { LandingCountdown } from "@/components/landing/evergreen-countdown";
import type { LandingBanner } from "@/lib/landing/config";
import { bannerCountdown } from "@/lib/landing/layout";
import type { LandingTexts } from "@/lib/landing/texts";
import { mediaUrl } from "@/lib/media";
import { cn } from "@/lib/utils";

const PHONE = "(max-width: 639.98px)";

/** One banner: a picture (with an optional phone version), or a coloured strip with a heading, text and button. */
export function LandingBannerCard({
  banner: b,
  slug,
  now,
  early = false,
  texts,
}: {
  banner: LandingBanner;
  slug: string;
  now: number;
  /** The first picture on the page loads straight away; all others wait until they are near the screen. */
  early?: boolean;
  texts?: LandingTexts;
}) {
  const src = mediaUrl(b.image_path, "site-media");
  const phoneSrc = mediaUrl(b.mobile_image_path, "site-media");
  const words = Boolean(b.heading || b.description || b.button_label);
  if (!src && !words) return null;
  const sizes = words ? "(min-width: 640px) 512px, 100vw" : "(min-width: 1024px) 1024px, 100vw";
  const load = early ? ({ loading: "eager", fetchPriority: "high" } as const) : ({ loading: "lazy" } as const);

  let picture: ReactNode = null;
  if (src) {
    const { props } = getImageProps({
      src,
      alt: b.alt || "",
      width: b.image_w ?? 1200,
      height: b.image_h ?? 400,
      sizes,
      ...load,
    });
    const phone = phoneSrc
      ? getImageProps({
          src: phoneSrc,
          alt: "",
          width: b.mobile_w ?? 800,
          height: b.mobile_h ?? 800,
          sizes: "100vw",
        }).props
      : null;
    picture = (
      <picture>
        {phone ? (
          <source media={PHONE} srcSet={phone.srcSet} sizes="100vw" width={phone.width} height={phone.height} />
        ) : null}
        {/* eslint-disable-next-line jsx-a11y/alt-text */}
        <img
          {...props}
          className={cn("h-auto w-full", !words && "lp-card rounded-2xl border border-[var(--lp-border)] shadow-sm")}
        />
      </picture>
    );
  }

  // A button without its own link goes to the order form.
  const href = b.link_url || (b.button_label ? "#order" : "");
  const link = href
    ? {
        href,
        ...(href.startsWith("https://") ? { target: "_blank", rel: "noopener noreferrer" } : {}),
      }
    : null;
  const body = words ? (
    <div
      className={cn(
        "lp-card grid items-center overflow-hidden rounded-2xl border border-[var(--lp-border)] shadow-sm",
        src && "sm:grid-cols-2",
      )}
      style={{ backgroundColor: b.bg_color ?? "var(--lp-card)", color: b.text_color ?? "var(--lp-text)" }}
    >
      <div className={cn("space-y-2 p-5 sm:p-8", !src && "text-center")}>
        {b.heading ? (
          <h2 data-lp="banner_title" className="font-display text-xl font-bold sm:text-2xl">
            {b.heading}
          </h2>
        ) : null}
        {b.description ? (
          <p data-lp="banner_text" className="text-sm leading-relaxed whitespace-pre-line sm:text-base">
            {b.description}
          </p>
        ) : null}
        {b.button_label && link ? (
          <a
            {...link}
            data-lp="cta"
            className="lp-btn mt-1 inline-flex h-11 items-center rounded-xl px-6 text-sm font-bold sm:text-base"
            style={{ backgroundColor: "var(--lp-cta)", color: "var(--lp-cta-ink)" }}
          >
            {b.button_label}
          </a>
        ) : null}
      </div>
      {picture ? <div className="order-first sm:order-last">{picture}</div> : null}
    </div>
  ) : link ? (
    <a {...link} aria-label={b.alt || "Open offer"}>
      {picture}
    </a>
  ) : (
    picture
  );

  const cd = bannerCountdown(b, now);
  return (
    <div
      data-banner={b.id}
      className={b.device === "mobile" ? "sm:hidden" : b.device === "desktop" ? "hidden sm:block" : ""}
    >
      {body}
      {cd ? (
        <div data-banner-countdown={b.id} className="mt-2 flex justify-center">
          <LandingCountdown
            mode="fixed"
            endsAt={cd.endsAtIso}
            storageKey={`${slug}.${b.id}`}
            label={cd.label}
            texts={texts}
            accentColor="var(--lp-cta)"
            textColor="var(--lp-cta-ink)"
          />
        </div>
      ) : null}
    </div>
  );
}
