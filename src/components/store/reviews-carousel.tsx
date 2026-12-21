"use client";
import Image from "next/image";
import { useRef } from "react";
import { ChevronLeft, ChevronRight, Star } from "lucide-react";
import { mediaUrl } from "@/lib/media";
import type { Testimonial } from "@/lib/content/queries";

/**
 * Homepage "Customer Reviews": admin-written promotional reviews in a swipeable, snap-scrolling carousel.
 * No verified-purchase claims or badges: these are not order-linked reviews.
 */
export function ReviewsCarousel({ title, items }: { title: string; items: Testimonial[] }) {
  const track = useRef<HTMLUListElement>(null);
  const move = (dir: 1 | -1) => {
    const el = track.current;
    if (el) el.scrollBy({ left: dir * Math.max(el.clientWidth * 0.8, 260), behavior: "smooth" });
  };
  return (
    <section aria-label={title} className="rounded-lg border bg-card p-3 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold sm:text-xl">{title}</h2>
        {items.length > 1 ? (
          <div className="hidden gap-2 sm:flex">
            <button
              type="button"
              onClick={() => move(-1)}
              aria-label="Previous reviews"
              className="grid size-9 place-items-center rounded-full border bg-background hover:bg-secondary"
            >
              <ChevronLeft className="size-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => move(1)}
              aria-label="Next reviews"
              className="grid size-9 place-items-center rounded-full border bg-background hover:bg-secondary"
            >
              <ChevronRight className="size-4" aria-hidden="true" />
            </button>
          </div>
        ) : null}
      </div>
      <ul
        ref={track}
        tabIndex={0}
        aria-label={`${title}, scroll sideways`}
        className="flex snap-x snap-mandatory [scrollbar-width:thin] gap-3 overflow-x-auto pb-2 sm:gap-4"
      >
        {items.map((r) => {
          const photo = mediaUrl(r.photo_path, "site-media");
          const stars = Math.min(5, Math.max(0, r.rating ?? 5));
          return (
            <li
              key={r.id}
              className="flex w-[82%] shrink-0 snap-start flex-col rounded-lg border bg-surface p-4 sm:w-[calc(50%-0.5rem)] lg:w-[calc(33.333%-0.7rem)]"
            >
              <p className="flex gap-0.5" role="img" aria-label={`${stars} out of 5 stars`}>
                {[1, 2, 3, 4, 5].map((i) => (
                  <Star
                    key={i}
                    aria-hidden="true"
                    className={`size-4 ${i <= stars ? "fill-accent stroke-accent" : "fill-none stroke-input"}`}
                  />
                ))}
              </p>
              <blockquote className="mt-2 flex-1 leading-relaxed">“{r.body}”</blockquote>
              <div className="mt-3 flex items-center gap-3">
                {photo ? (
                  <Image src={photo} alt="" width={40} height={40} className="size-10 rounded-full object-cover" />
                ) : null}
                <p className="min-w-0 text-sm">
                  <span className="block truncate font-medium">{r.customer_name}</span>
                  {r.location ? <span className="block truncate text-muted-foreground">{r.location}</span> : null}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
