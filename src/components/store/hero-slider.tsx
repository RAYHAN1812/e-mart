"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";
import { BannerPicture } from "./banner-picture";
import { BannerWords, linkName, pictureAlt, withWords, type Slide } from "./banner-words";

const INTERVAL = 6500;

/**
 * Compact crossfading hero. Each indicator fills over the slide's time on screen.
 * Hover, focus or reduced motion stop it, and so does the pause button (phones have no hover).
 */
export function HeroSlider({
  slides,
  className,
  slim = false,
}: {
  slides: Slide[];
  className?: string;
  /** Lower, for a banner above a list of products. */
  slim?: boolean;
}) {
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [stopped, setStopped] = useState(false);
  const paused = held || stopped;
  const [still, setStill] = useState(false);
  const touch = useRef<number | null>(null);
  /** Each banner's width / height, so mobile can show the whole picture. Learned when it loads if not known yet. */
  const [ratios, setRatios] = useState<Record<string, number>>(() =>
    Object.fromEntries(slides.flatMap((s) => (s.phoneRatio ? [[s.id, s.phoneRatio]] : []))),
  );
  const count = slides.length;
  const go = useCallback((i: number) => setIndex((i + count) % count), [count]);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const on = () => setStill(mq.matches);
    const first = setTimeout(on, 0);
    mq.addEventListener("change", on);
    return () => {
      clearTimeout(first);
      mq.removeEventListener("change", on);
    };
  }, []);

  useEffect(() => {
    if (count < 2 || paused || still) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % count), INTERVAL);
    return () => clearTimeout(t);
  }, [count, paused, still, index]);

  if (!count) return null;
  const shown = slides[index] ?? slides[0]!;
  // Words need some height, also on a very wide picture.
  const phoneRatio = Math.min(ratios[shown.id] ?? 16 / 9, withWords(shown) ? 16 / 9 : Infinity);
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Promotions"
      className={cn("relative isolate overflow-hidden rounded-2xl bg-primary text-white", className)}
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      {/* Phones: the box takes the active banner's own proportions and the picture is fitted whole (no cropping).
          sm and up keep the original cropped, fixed-ratio hero. */}
      <div
        className={cn(
          "relative [aspect-ratio:var(--hero-ar,16/9)] transition-[aspect-ratio] duration-300 sm:transition-none",
          slim ? "sm:aspect-[4/1]" : "sm:aspect-[21/9] lg:aspect-auto lg:h-full lg:min-h-[340px]",
        )}
        style={{ "--hero-ar": phoneRatio } as React.CSSProperties}
      >
        {slides.map((s, i) => {
          const active = i === index;
          return (
            <div
              key={s.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${bnNum(i + 1)} of ${bnNum(count)}`}
              aria-hidden={!active}
              className={cn(
                "absolute inset-0 transition-opacity duration-1000 ease-out",
                active ? "z-10 opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <div key={active ? `on-${index}` : "off"} className="absolute inset-0">
                <BannerPicture
                  image={s.image}
                  phoneImage={s.phoneImage}
                  alt={pictureAlt(s)}
                  first={i === 0}
                  sizes="(min-width: 1440px) 1392px, 100vw"
                  className={cn("sm:object-cover", withWords(s) ? "object-cover" : "object-contain")}
                  onLoad={({ currentTarget: { naturalWidth: w, naturalHeight: h } }) => {
                    if (w && h) setRatios((r) => (r[s.id] === w / h ? r : { ...r, [s.id]: w / h }));
                  }}
                />
                {withWords(s) ? (
                  <BannerWords title={s.title} subtitle={s.subtitle} cta={s.cta} position={s.words!} />
                ) : null}
              </div>
              {s.href && active ? (
                <Link href={s.href} aria-label={linkName(s)} className="absolute inset-0 z-10" />
              ) : null}
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <div className="absolute inset-x-4 bottom-1 z-30 flex items-center gap-4 sm:inset-x-10 sm:bottom-4">
          <div className="flex flex-1 gap-2">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show slide ${i + 1}`}
                aria-current={i === index}
                className="group/dot relative h-6 flex-1 sm:max-w-20"
              >
                <span className="absolute inset-x-0 top-1/2 h-[3px] -translate-y-1/2 overflow-hidden rounded-full bg-white/30 transition-colors group-hover/dot:bg-white/50">
                  {i === index ? (
                    <span
                      key={`${index}-${paused}`}
                      className={cn("absolute inset-0 rounded-full bg-white", !still && !paused && "animate-fill")}
                      style={{ "--fill-duration": `${INTERVAL}ms` } as React.CSSProperties}
                    />
                  ) : i < index ? (
                    <span className="absolute inset-0 rounded-full bg-white/70" />
                  ) : null}
                </span>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            {still ? null : (
              <button
                type="button"
                onClick={() => {
                  setStopped(!stopped);
                  // Pressing play means now, not once the pointer has left the banner.
                  if (stopped) setHeld(false);
                }}
                aria-label={stopped ? "Play the slides" : "Pause the slides"}
                className="grid size-6 place-items-center rounded-full bg-black/35 text-white transition hover:bg-black/60 sm:size-10 sm:border sm:border-white/30 sm:bg-white/10 sm:backdrop-blur sm:hover:bg-white sm:hover:text-foreground"
              >
                {stopped ? (
                  <Play className="size-3 fill-current sm:size-4" aria-hidden="true" />
                ) : (
                  <Pause className="size-3 fill-current sm:size-4" aria-hidden="true" />
                )}
              </button>
            )}
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Previous slide"
              className="hidden size-10 place-items-center rounded-full border border-white/30 bg-white/10 backdrop-blur transition hover:bg-white hover:text-foreground sm:grid"
            >
              <ChevronLeft className="size-5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Next slide"
              className="hidden size-10 place-items-center rounded-full border border-white/30 bg-white/10 backdrop-blur transition hover:bg-white hover:text-foreground sm:grid"
            >
              <ChevronRight className="size-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
