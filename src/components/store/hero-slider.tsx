"use client";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

export type Slide = {
  id: string;
  title: string;
  subtitle: string | null;
  image: string;
  href: string | null;
  cta: string | null;
};

export function HeroSlider({ slides }: { slides: Slide[] }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const touch = useRef<number | null>(null);
  const count = slides.length;
  const go = useCallback((i: number) => setIndex((i + count) % count), [count]);

  useEffect(() => {
    if (count < 2 || paused || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % count), 6000);
    return () => clearInterval(t);
  }, [count, paused]);

  if (!count) return null;
  return (
    <section
      aria-roledescription="carousel"
      aria-label="Promotions"
      className="relative overflow-hidden rounded-xl bg-primary"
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
      <div
        className="flex transition-transform duration-700 ease-out motion-reduce:transition-none"
        style={{ transform: `translateX(-${index * 100}%)` }}
      >
        {slides.map((s, i) => (
          <div
            key={s.id}
            role="group"
            aria-roledescription="slide"
            aria-label={`${i + 1} of ${count}`}
            aria-hidden={i !== index}
            className="relative aspect-[4/5] w-full shrink-0 sm:aspect-[21/9]"
          >
            <Image
              src={s.image}
              alt=""
              fill
              priority={i === 0}
              sizes="(min-width: 1280px) 1232px, 100vw"
              className="object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/55 via-black/25 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 text-white sm:top-0 sm:flex sm:max-w-xl sm:flex-col sm:justify-center sm:p-12">
              <h2
                className="font-display text-4xl leading-[1.05] font-medium tracking-[-0.02em] text-balance sm:text-5xl lg:text-6xl"
                style={{ fontVariationSettings: '"SOFT" 50, "opsz" 144' }}
              >
                {s.title}
              </h2>
              {s.subtitle ? <p className="mt-3 max-w-md text-base text-white/85 sm:text-lg">{s.subtitle}</p> : null}
              {s.href ? (
                <Link
                  href={s.href}
                  tabIndex={i === index ? 0 : -1}
                  className="mt-6 inline-flex h-12 w-fit items-center rounded-md bg-accent px-6 font-medium text-accent-foreground hover:bg-accent/90"
                >
                  {s.cta ?? "Shop now"}
                </Link>
              ) : null}
            </div>
          </div>
        ))}
      </div>
      {count > 1 ? (
        <>
          <div className="absolute right-4 bottom-4 flex gap-2 sm:right-6 sm:bottom-6">
            <button
              type="button"
              onClick={() => go(index - 1)}
              aria-label="Previous slide"
              className="grid size-10 place-items-center rounded-full bg-white/90 text-foreground hover:bg-white"
            >
              <ChevronLeft className="size-5" />
            </button>
            <button
              type="button"
              onClick={() => go(index + 1)}
              aria-label="Next slide"
              className="grid size-10 place-items-center rounded-full bg-white/90 text-foreground hover:bg-white"
            >
              <ChevronRight className="size-5" />
            </button>
          </div>
          <div className="absolute top-4 right-4 flex gap-1.5 sm:top-auto sm:right-auto sm:bottom-8 sm:left-12">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => go(i)}
                aria-label={`Show slide ${i + 1}`}
                aria-current={i === index}
                className={cn("h-1.5 rounded-full bg-white/50 transition-all", i === index ? "w-6 bg-white" : "w-1.5")}
              />
            ))}
          </div>
        </>
      ) : null}
    </section>
  );
}
