import { langOf } from "@/lib/bn";
import { cn } from "@/lib/utils";

type WordsPosition = "none" | "left" | "center" | "right";
type Words = { title: string | null; subtitle: string | null; cta: string | null; position: WordsPosition };

const hasWords = (w: Pick<Words, "title" | "subtitle" | "position">) =>
  w.position !== "none" && !!(w.title || w.subtitle);

export type Slide = {
  id: string;
  title: string;
  subtitle: string | null;
  image: string;
  /** Shown on phones instead of `image`. */
  phoneImage?: string | null;
  /** Width divided by height, when the server could read it. */
  ratio?: number | null;
  /** The same for the picture phones show. */
  phoneRatio?: number | null;
  alt?: string | null;
  /** Where the title, subtitle and button stand on the picture. */
  words?: WordsPosition;
  href: string | null;
  cta: string | null;
};

/** Whether the headline or subtitle is written on the picture. */
export const withWords = (s: Slide) => hasWords({ title: s.title, subtitle: s.subtitle, position: s.words ?? "none" });

/** With the words written on the picture, a screen reader should not hear the headline twice. */
export const pictureAlt = (s: Slide) => s.alt || (withWords(s) ? "" : s.title || "Offer");
export const linkName = (s: Slide) =>
  (withWords(s) ? [s.title, s.cta].filter(Boolean).join(": ") : s.alt || s.title) || "Open offer";

/**
 * The headline, subtitle and button staff put on a banner picture. The picture gets darker behind them, so they can be read
 * on any photo. The whole banner is the link, so the button is only drawn here.
 */
export function BannerWords({ title, subtitle, cta, position, className }: Words & { className?: string }) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute inset-0 z-[5] flex flex-col justify-center gap-1.5 px-5 py-4 text-white sm:gap-3 sm:px-12",
        position === "left" && "items-start bg-gradient-to-r from-black/75 via-black/45 to-black/10 text-left",
        position === "center" && "items-center bg-black/50 text-center",
        position === "right" && "items-end bg-gradient-to-l from-black/75 via-black/45 to-black/10 text-right",
        className,
      )}
    >
      {title ? (
        <p
          lang={langOf(title)}
          className="line-clamp-2 max-w-[22ch] font-display text-xl leading-tight font-bold text-balance sm:text-4xl"
        >
          {title}
        </p>
      ) : null}
      {subtitle ? (
        <p lang={langOf(subtitle)} className="line-clamp-2 max-w-[46ch] text-sm text-pretty text-white/90 sm:text-lg">
          {subtitle}
        </p>
      ) : null}
      {cta ? (
        <span
          lang={langOf(cta)}
          className="mt-1 inline-flex h-9 items-center rounded-md bg-accent px-4 text-sm font-semibold text-accent-foreground sm:h-11 sm:px-6 sm:text-base"
        >
          {cta}
        </span>
      ) : null}
    </div>
  );
}
