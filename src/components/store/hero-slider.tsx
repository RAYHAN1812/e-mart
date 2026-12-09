"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

export type Slide = {
  id: string;
  title: string;
  subtitle: string | null;
  image: string;
  href: string | null;
  cta: string | null;
};

const INTERVAL = 6500;

/**
 * Compact crossfading hero. Each indicator fills over the slide's time on screen.
 * Hover, focus or reduced motion stop it.
 */
export function HeroSlider({ slides, className }: { slides: Slide[]; className?: string }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const touch = useRef<number | null>(null);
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
  return (
    <section
      aria-roledescription="carousel"
      aria-label="অফার"
      className={cn("relative isolate overflow-hidden rounded-2xl bg-primary text-white", className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 40) go(index + (dx < 0 ? 1 : -1));
        touch.current = null;
      }}
    >
      <div className="relative aspect-[16/9] sm:aspect-[21/9] lg:aspect-auto lg:h-full lg:min-h-[340px]">
        {slides.map((s, i) => {
          const active = i === index;
          return (
            <div
              key={s.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${bnNum(i + 1)}/${bnNum(count)}`}
              aria-hidden={!active}
              className={cn(
                "absolute inset-0 transition-opacity duration-1000 ease-out",
                active ? "z-10 opacity-100" : "pointer-events-none opacity-0",
              )}
            >
              <div
                key={active ? `on-${index}` : "off"}
                className="absolute inset-0"
              >
                <Image
                  src={s.image}
                  alt=""
                  fill
                  priority={i === 0}
                  sizes="(min-width: 1024px) 820px, 100vw"
                  className="object-cover"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent sm:bg-gradient-to-r sm:from-black/65 sm:via-black/25" />
              {active ? (
                <div
                  key={index}
                  className="absolute inset-x-0 bottom-0 p-4 pb-10 sm:top-0 sm:flex sm:max-w-lg sm:flex-col sm:justify-center sm:p-10"
                >
                  <h2
                    className="animate-rise font-display text-2xl leading-tight font-bold text-balance sm:text-4xl lg:text-[2.75rem]"
                   
                  >
                    {s.title}
                  </h2>
                  {s.subtitle ? (
                    <p
                      className="mt-2 hidden max-w-md animate-rise text-base text-white/90 sm:block"
                      style={{ animationDelay: "120ms" }}
                    >
                      {s.subtitle}
                    </p>
                  ) : null}
                  {s.href ? (
                    <Link
                      href={s.href}
                      className="mt-3 inline-flex h-10 w-fit animate-rise items-center rounded-full bg-accent px-5 text-sm font-semibold text-accent-foreground transition-colors hover:bg-accent/90 sm:mt-6 sm:h-12 sm:px-7 sm:text-base"
                      style={{ animationDelay: "240ms" }}
                    >
                      {s.cta ?? "এখনই কিনুন"}
                    </Link>
                  ) : null}
                </div>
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
                aria-label={`${bnNum(i + 1)} নম্বর স্লাইড দেখুন`}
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
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="আগের স্লাইড"
              className="hidden size-10 place-items-center rounded-full border border-white/30 sm:grid bg-white/10 backdrop-blur transition hover:bg-white hover:text-foreground"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="পরের স্লাইড"
              className="hidden size-10 place-items-center rounded-full border border-white/30 sm:grid bg-white/10 backdrop-blur transition hover:bg-white hover:text-foreground"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
