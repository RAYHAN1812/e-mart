"use client";
import Image from "next/image";
import { useState } from "react";
import { Dialog } from "radix-ui";
import { Play, X, ZoomIn } from "lucide-react";
import { cn } from "@/lib/utils";

export type GalleryImage = { url: string; alt: string };
export type GalleryVideo = { provider: string; url: string; title: string | null };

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
  const media = [
    ...images.map((i) => ({ kind: "image" as const, ...i })),
    ...videos.map((v) => ({ kind: "video" as const, ...v, alt: v.title ?? `${name} video` })),
  ];
  const current = media[index];
  if (!current) return <div className="aspect-[4/5] rounded-xl bg-surface" />;

  return (
    <div className="flex flex-col-reverse gap-3 md:flex-row">
      {media.length > 1 ? (
        <ul className="flex gap-2 overflow-x-auto md:flex-col md:overflow-visible" aria-label="Product media">
          {media.map((m, i) => (
            <li key={`${m.kind}-${i}`}>
              <button
                type="button"
                onClick={() => setIndex(i)}
                aria-label={m.kind === "video" ? `Play video: ${m.alt}` : `Show image ${i + 1}`}
                aria-current={i === index}
                className={cn(
                  "relative block size-16 overflow-hidden rounded-md border-2 bg-surface md:size-20",
                  i === index ? "border-primary" : "border-transparent",
                )}
              >
                {m.kind === "image" ? (
                  <Image src={m.url} alt="" fill sizes="80px" className="object-cover" />
                ) : (
                  <Play className="absolute inset-0 m-auto size-6 text-primary" />
                )}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="relative flex-1">
        {current.kind === "image" ? (
          <>
            <div
              className="relative aspect-[4/5] cursor-zoom-in overflow-hidden rounded-xl bg-surface"
              onMouseMove={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                setZoom({ x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 });
              }}
              onMouseLeave={() => setZoom(null)}
              onClick={() => setOpen(true)}
            >
              <Image
                src={current.url}
                alt={current.alt}
                fill
                priority
                sizes="(min-width: 1024px) 45vw, 100vw"
                className="object-cover transition-transform duration-200 motion-reduce:transition-none"
                style={zoom ? { transform: "scale(2)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
              />
            </div>
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="absolute right-3 bottom-3 grid size-10 place-items-center rounded-full bg-white/90 shadow-sm"
              aria-label="View full size"
            >
              <ZoomIn className="size-5" />
            </button>
            <Dialog.Root open={open} onOpenChange={setOpen}>
              <Dialog.Portal>
                <Dialog.Overlay className="fixed inset-0 z-50 bg-black/85" />
                <Dialog.Content className="fixed inset-0 z-50 grid place-items-center p-4" aria-describedby={undefined}>
                  <Dialog.Title className="sr-only">{current.alt}</Dialog.Title>
                  <div className="relative h-full max-h-[90dvh] w-full max-w-4xl touch-pinch-zoom overflow-auto">
                    <Image src={current.url} alt={current.alt} fill sizes="100vw" className="object-contain" />
                  </div>
                  <Dialog.Close
                    className="absolute top-4 right-4 grid size-11 place-items-center rounded-full bg-white text-foreground"
                    aria-label="Close"
                  >
                    <X className="size-5" />
                  </Dialog.Close>
                </Dialog.Content>
              </Dialog.Portal>
            </Dialog.Root>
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
    </div>
  );
}
