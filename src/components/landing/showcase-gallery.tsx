"use client";
import { ChevronLeft, ChevronRight, X, ZoomIn } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useState } from "react";

export type ShowcaseMediaItem = {
  url: string;
  alt: string;
  /** Written by staff, shown under the picture. */
  caption?: string;
};

/** Interactive product showcase gallery with click-to-zoom lightbox and keyboard navigation. */
export function ShowcaseGallery({
  images,
  cardBg,
  zoom = true,
}: {
  images: ShowcaseMediaItem[];
  cardBg?: string;
  /** false: the pictures only stand there, tapping them does nothing. */
  zoom?: boolean;
}) {
  const [active, setActive] = useState<number | null>(null);

  const prev = useCallback(() => {
    setActive((i) => (i === null ? null : (i - 1 + images.length) % images.length));
  }, [images.length]);

  const next = useCallback(() => {
    setActive((i) => (i === null ? null : (i + 1) % images.length));
  }, [images.length]);

  useEffect(() => {
    if (active === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setActive(null);
      if (e.key === "ArrowLeft") prev();
      if (e.key === "ArrowRight") next();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, prev, next]);

  if (!images.length) return null;

  return (
    <>
      <div
        className={`lp-grid ${
          images.length === 1
            ? "mx-auto grid max-w-2xl grid-cols-1"
            : images.length === 2
              ? "grid grid-cols-1 gap-3 sm:grid-cols-2"
              : images.length === 3
                ? "grid grid-cols-1 gap-3 sm:grid-cols-3"
                : "grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
        }`}
      >
        {images.map((img, i) => (
          <figure key={`${img.url}-${i}`} className="min-w-0">
            <button
              type="button"
              disabled={!zoom}
              onClick={() => setActive(i)}
              className="lp-media group relative block aspect-square w-full overflow-hidden rounded-xl border border-black/10 transition-transform focus-visible:ring-2 focus-visible:ring-primary focus-visible:outline-none enabled:hover:-translate-y-0.5 enabled:hover:shadow-md"
              style={{ backgroundColor: cardBg || "#FFFFFF" }}
              aria-label={zoom ? `View image ${i + 1}: ${img.alt}` : undefined}
            >
              <Image
                src={img.url}
                alt={img.alt}
                fill
                sizes={images.length === 1 ? "(min-width: 704px) 672px, 100vw" : "(min-width: 768px) 280px, 50vw"}
                className="object-contain p-1.5 transition-transform duration-300 group-hover:scale-105"
                loading="lazy"
              />
              {zoom ? (
                <span className="pointer-events-none absolute right-2 bottom-2 grid size-7 place-items-center rounded-full bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100">
                  <ZoomIn className="size-3.5" aria-hidden />
                </span>
              ) : null}
            </button>
            {img.caption ? (
              <figcaption data-part="item_text" className="mt-1.5 text-center text-sm break-words">
                {img.caption}
              </figcaption>
            ) : null}
          </figure>
        ))}
      </div>

      {active !== null && images[active] ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-xs"
          onClick={() => setActive(null)}
        >
          <button
            type="button"
            aria-label="Close preview"
            onClick={() => setActive(null)}
            className="absolute top-4 right-4 grid size-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25"
          >
            <X className="size-5" />
          </button>

          {images.length > 1 ? (
            <button
              type="button"
              aria-label="Previous image"
              onClick={(e) => {
                e.stopPropagation();
                prev();
              }}
              className="absolute left-3 grid size-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:left-6"
            >
              <ChevronLeft className="size-6" />
            </button>
          ) : null}

          <div
            className="relative h-[78vh] w-full max-w-3xl overflow-hidden rounded-xl bg-white/5"
            onClick={(e) => e.stopPropagation()}
          >
            <Image
              src={images[active]!.url}
              alt={images[active]!.alt}
              fill
              sizes="90vw"
              className="object-contain"
              priority
            />
            {images[active]!.alt ? (
              <p className="absolute inset-x-0 bottom-0 bg-black/60 px-4 py-2 text-center text-sm text-white">
                {images[active]!.alt} ({active + 1}/{images.length})
              </p>
            ) : null}
          </div>

          {images.length > 1 ? (
            <button
              type="button"
              aria-label="Next image"
              onClick={(e) => {
                e.stopPropagation();
                next();
              }}
              className="absolute right-3 grid size-10 place-items-center rounded-full bg-white/15 text-white hover:bg-white/25 sm:right-6"
            >
              <ChevronRight className="size-6" />
            </button>
          ) : null}
        </div>
      ) : null}
    </>
  );
}
