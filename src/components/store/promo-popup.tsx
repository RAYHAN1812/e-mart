"use client";
import { X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BannerPicture } from "./banner-picture";
import { BannerWords, linkName, pictureAlt, withWords, type Slide } from "./banner-words";
import { Modal } from "./modal";

const WAIT = 4000;
const DAY = 24 * 60 * 60 * 1000;
/** Nobody is interrupted while ordering, paying, signing in or looking up an order. */
const QUIET = /^\/(cart|checkout|order|track-order|account)(\/|$)/;

const lastShown = (id: string) => {
  try {
    return Number(localStorage.getItem(`popup:${id}`)) || 0;
  } catch {
    return 0;
  }
};

const busy = () =>
  document.hidden ||
  QUIET.test(location.pathname) ||
  !!document.querySelector('[role="dialog"]') ||
  !!document.activeElement?.matches("input, textarea, select");

/** The picture itself, as large as the screen allows without cutting anything off. */
export function PopupPicture({ popup: p, onFollow }: { popup: Slide; onFollow?: () => void }) {
  return (
    <div
      className="relative [aspect-ratio:var(--phone)] w-[min(92vw,28rem,calc(78dvh*var(--phone)))] overflow-hidden rounded-xl bg-secondary sm:[aspect-ratio:var(--wide)] sm:w-[min(92vw,36rem,calc(78dvh*var(--wide)))]"
      style={{ "--phone": p.phoneRatio ?? 1, "--wide": p.ratio ?? 1 } as React.CSSProperties}
    >
      <BannerPicture
        image={p.image}
        phoneImage={p.phoneImage}
        alt={pictureAlt(p)}
        sizes="(min-width: 640px) 576px, 92vw"
        className="object-cover"
      />
      {withWords(p) ? (
        <BannerWords title={p.title} subtitle={p.subtitle} cta={p.cta} position={p.words!} className="sm:px-8" />
      ) : null}
      {p.href ? (
        <Link href={p.href} aria-label={linkName(p)} onClick={onFollow} className="absolute inset-0 z-10" />
      ) : null}
    </div>
  );
}

/** The popup of admin Content: a few seconds after a visitor arrives, at most once a day. */
export function PromoPopup({ popup }: { popup: Slide }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (Date.now() - lastShown(popup.id) < DAY) return;
    const timer = setInterval(() => {
      if (busy()) return;
      clearInterval(timer);
      try {
        localStorage.setItem(`popup:${popup.id}`, String(Date.now()));
      } catch {
        // Private browsing: it may come again on the next visit.
      }
      setOpen(true);
    }, WAIT);
    return () => clearInterval(timer);
  }, [popup.id]);
  const close = () => setOpen(false);
  return (
    <Modal
      open={open}
      onClose={close}
      label={popup.title || popup.alt || "Offer"}
      className="inset-0 m-auto size-fit animate-in fade-in-0 zoom-in-95"
    >
      <PopupPicture popup={popup} onFollow={close} />
      <button
        type="button"
        onClick={close}
        aria-label="Close"
        className="absolute top-2 right-2 z-20 grid size-11 place-items-center rounded-full bg-black/60 text-white hover:bg-black/80"
      >
        <X className="size-5" aria-hidden="true" />
      </button>
    </Modal>
  );
}
