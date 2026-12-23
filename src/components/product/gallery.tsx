"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight, Pause, Play, X, ZoomIn } from "lucide-react";
import { Modal } from "@/components/store/modal";
import { cn } from "@/lib/utils";
import { bnNum } from "@/lib/bn";

export type GalleryImage = { url: string; alt: string; caption?: string | null; description?: string | null };
export type GalleryVideo = { provider: string; url: string; title: string | null };

/** The words the shop wrote with a picture. */
function Words({ image: { caption, description } }: { image: GalleryImage }) {
  return (
    <>
      {caption ? <p className="font-medium">{caption}</p> : null}
      {description ? <p className="text-sm whitespace-pre-line opacity-80">{description}</p> : null}
    </>
  );
}

function embedUrl(v: GalleryVideo): string | null {
  if (v.provider === "youtube") {
    const id = v.url.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1];
    return id ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  return v.provider === "storage" ? v.url : null;
}

export function ProductGallery({
  images,
  videos,
  name,
}: {
  images: GalleryImage[];
  videos: GalleryVideo[];
  name: string;
}) {
  const [index, setIndex] = useState(0);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [open, setOpen] = useState(false);
  const touch = useRef<number | null>(null);
  const media = [
    ...images.map((i) => ({ kind: "image" as const, ...i })),
    ...videos.map((v) => ({ kind: "video" as const, ...v, alt: v.title ?? `${name} video` })),
  ];
  const current = media[index];
  // Slides on its own every 4 seconds. Hovering, zooming, the full-size view and reduced motion hold it;
  // choosing a picture or the pause button stops it.
  const [hover, setHover] = useState(false);
  const [stopped, setStopped] = useState(false);
  const show = (i: number) => {
    setIndex((i + media.length) % media.length);
    setStopped(true);
  };
  const playing = current?.kind === "image" && media.length > 1 && !stopped && !hover && !zoom && !open;
  useEffect(() => {
    if (!playing || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setIndex((i) => (i + 1) % media.length), 4000);
    return () => clearTimeout(t);
  }, [playing, index, media.length]);
  if (!current) return <div className="aspect-square rounded-xl bg-surface" />;

  return (
    <div className="flex flex-col-reverse gap-3">
      {media.length > 1 ? (
        <ul className="-m-1 flex gap-2 overflow-x-auto p-1" aria-label="Product media">
          {media.map((m, i) => (
            <li key={`${m.kind}-${i}`}>
              <button
                type="button"
                onClick={() => show(i)}
                aria-label={m.kind === "video" ? `Play video: ${m.alt}` : `Show image ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "relative block size-16 overflow-hidden rounded-xl bg-surface ring-2 ring-offset-2 transition-all duration-300 md:size-20",
                  i === index ? "ring-primary" : "opacity-70 ring-transparent hover:opacity-100",
                )}
              >
                {m.kind === "image" ? (
                  <Image src={m.url} alt="" fill sizes="80px" className="bg-white object-contain" />
                ) : (
                  <Play className="absolute inset-0 m-auto size-6 text-primary" />
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex-1">
        <div className="relative">
          {current.kind === "image" ? (
            <>
              <div
                className="relative aspect-square cursor-zoom-in touch-pan-y overflow-hidden rounded-2xl bg-white"
                onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
                onTouchEnd={(e) => {
                  if (touch.current === null) return;
                  const dx = e.changedTouches[0].clientX - touch.current;
                  if (Math.abs(dx) > 40 && media.length > 1) show(index + (dx < 0 ? 1 : -1));
                  touch.current = null;
                }}
                onPointerMove={(e) => {
                  if (e.pointerType !== "mouse") return;
                  const r = e.currentTarget.getBoundingClientRect();
                  setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === "mouse") setHover(true);
                }}
                onPointerLeave={() => {
                  setZoom(null);
                  setHover(false);
                }}
                onClick={() => setOpen(true)}
              >
                <Image
                  key={current.url}
                  src={current.url}
                  alt={current.alt}
                  fill
                  preload
                  fetchPriority="high"
                  sizes="(min-width: 1024px) 45vw, 100vw"
                  className="animate-in object-contain transition-transform duration-200 fade-in-0 zoom-in-[1.02] motion-reduce:transition-none"
                  style={zoom ? { transform: "scale(2)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
                />
              </div>
              {media.length > 1 ? (
                <>
                  <button
                    type="button"
                    onClick={() => show(index - 1)}
                    aria-label="Previous image"
                    className="absolute top-1/2 left-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:scale-105 hover:bg-white"
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => show(index + 1)}
                    aria-label="Next image"
                    className="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:scale-105 hover:bg-white"
                  >
                    <ChevronRight className="size-5" />
                  </button>
                  <div className="tabular absolute bottom-3 left-3 flex items-center rounded-full bg-black/55 pr-2.5 text-xs font-medium text-white backdrop-blur motion-reduce:pl-2.5">
                    <button
                      type="button"
                      onClick={() => setStopped(!stopped)}
                      aria-label={stopped ? "Play the pictures" : "Pause the pictures"}
                      className="grid size-7 place-items-center rounded-full motion-reduce:hidden"
                    >
                      {stopped ? <Play className="size-3 fill-current" /> : <Pause className="size-3 fill-current" />}
                    </button>
                    <span className="py-1.5">
                      {bnNum(index + 1)} / {bnNum(media.length)}
                    </span>
                  </div>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setOpen(true)}
                className="absolute right-3 bottom-3 grid size-10 place-items-center rounded-full bg-white/90 shadow-sm backdrop-blur transition hover:scale-105 hover:bg-white"
                aria-label="View full size"
              >
                <ZoomIn className="size-5" />
              </button>
              <Modal
                open={open}
                onClose={() => setOpen(false)}
                label={current.alt}
                backdropClassName="bg-black/85"
                className="inset-0 grid place-items-center p-4"
              >
                <div className="flex h-full max-h-[90dvh] w-full max-w-4xl flex-col gap-3">
                  <div className="relative min-h-0 flex-1 touch-pinch-zoom overflow-auto">
                    <Image src={current.url} alt={current.alt} fill sizes="100vw" className="object-contain" />
                  </div>
                  <div className="max-h-[30dvh] overflow-y-auto text-center text-white">
                    <Words image={current} />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-white text-foreground"
                  aria-label="Close"
                >
                  <X className="size-5" />
                </button>
              </Modal>
            </>
          ) : (
            <div className="aspect-video overflow-hidden rounded-xl bg-black">
              {embedUrl(current) ? (
                <iframe
                  src={embedUrl(current)!}
                  title={current.alt}
                  className="size-full"
                  allow="encrypted-media; picture-in-picture"
                  allowFullScreen
                  loading="lazy"
                />
              ) : (
                <a
                  href={current.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="grid size-full place-items-center text-white underline"
                >
                  Watch video
                </a>
              )}
            </div>
          )}
        </div>
        {images.some((i) => i.caption || i.description) ? (
          // All in one place, so the page below doesn't jump when the next picture has fewer words.
          <div className="mt-3 grid text-center">
            {images.map((image, i) => (
              <div key={i} className={cn("col-start-1 row-start-1", i !== index && "invisible")}>
                <Words image={image} />
              </div>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}
