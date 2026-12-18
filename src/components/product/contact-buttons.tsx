import { styleCss, type TextStyle } from "@/lib/catalog/text-style";
import { cn } from "@/lib/utils";

/** wa.me wants the number with country code and no symbols: 01XXXXXXXXX becomes 8801XXXXXXXXX. */
export function whatsappLink(number: string, text: string): string | null {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.startsWith("880") ? digits : digits.startsWith("0") ? `88${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

/** Formats a local Bangladesh WhatsApp number cleanly for display. */
function displayPhone(number: string): string {
  const clean = number.trim();
  return clean || "";
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91S17.5 2 12.04 2Zm5.8 14.01c-.24.68-1.42 1.3-1.95 1.38-.5.08-1.13.11-1.82-.11-.42-.13-.96-.31-1.65-.61-2.9-1.25-4.79-4.18-4.93-4.38-.14-.2-1.17-1.56-1.17-2.98s.74-2.12 1-2.4c.26-.29.58-.36.77-.36h.55c.18 0 .42-.07.65.5.24.58.82 2 .89 2.14.07.15.12.32.02.51-.1.2-.14.32-.29.49-.14.17-.3.38-.43.51-.14.14-.29.3-.13.59.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.28 2.3 1.42.29.15.46.12.63-.07.17-.2.72-.84.91-1.13.2-.29.39-.24.65-.14.27.1 1.69.8 1.98.94.29.15.48.22.55.34.07.12.07.7-.17 1.38Z" />
    </svg>
  );
}

function MessengerIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2C6.48 2 2 6.14 2 11.25c0 2.9 1.45 5.49 3.72 7.18V22l3.4-1.87c.91.25 1.88.39 2.88.39 5.52 0 10-4.14 10-9.25S17.52 2 12 2Zm1.06 12.46-2.55-2.72-4.98 2.72 5.47-5.81 2.61 2.72 4.92-2.72-5.47 5.81Z" />
    </svg>
  );
}

type Props = {
  whatsapp: string;
  messenger: string | null;
  productName: string;
  whatsappStyle?: TextStyle;
  messengerStyle?: TextStyle;
};

/**
 * Attractive full-width WhatsApp & Messenger buttons shown under the price of single-price products.
 * Numbers and links come from admin Settings; there is intentionally NO Call button.
 */
export function ContactButtons({ whatsapp, messenger, productName, whatsappStyle, messengerStyle }: Props) {
  const wa = whatsappStyle?.hidden ? null : whatsappLink(whatsapp, `Hello, I want to ask about: ${productName}`);
  const msgHref = messengerStyle?.hidden ? null : messenger;
  const shownPhone = displayPhone(whatsapp);
  const waPrefix = whatsappStyle?.text || "WhatsApp Message";
  const msgLabel = messengerStyle?.text || "মেসেজ করতে ক্লিক করুন";
  if (!wa && !msgHref) return null;
  return (
    <div className="grid gap-2.5">
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#1B8A3B] to-[#21A648] px-5 py-2.5 font-sans text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98] sm:text-base"
          style={styleCss({ ...whatsappStyle, bg: undefined, align: undefined })}
        >
          <WhatsAppIcon className="size-5 shrink-0" />
          <span className="tabular">{shownPhone ? `${waPrefix}: ${shownPhone}` : waPrefix}</span>
        </a>
      ) : null}
      {msgHref ? (
        <a
          href={msgHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#006AFF] via-[#8E2DE2] to-[#E9407A] px-5 py-2.5 font-sans text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98] sm:text-base"
          style={styleCss({ ...messengerStyle, bg: undefined, align: undefined })}
        >
          <MessengerIcon className="size-5 shrink-0" />
          <span>{msgLabel}</span>
        </a>
      ) : null}
    </div>
  );
}

/**
 * Icon-only floating chat buttons on the right edge, for package-based products.
 * Positioned clear of the mobile tab bar, mobile sticky buy bar, and checkout controls.
 */
export function ContactFloat({
  whatsapp,
  messenger,
  productName,
  whatsappStyle,
  messengerStyle,
  className,
}: Props & { className?: string }) {
  const wa = whatsappStyle?.hidden ? null : whatsappLink(whatsapp, `Hello, I want to ask about: ${productName}`);
  const msgHref = messengerStyle?.hidden ? null : messenger;
  if (!wa && !msgHref) return null;
  const base =
    "grid size-10 place-items-center rounded-full text-white shadow-lg ring-2 ring-white/90 transition-transform hover:scale-105 active:scale-95 sm:size-12";
  return (
    <div
      className={cn(
        "fixed right-2.5 bottom-[calc(env(safe-area-inset-bottom)+9rem)] z-30 flex flex-col gap-2 sm:right-4 md:bottom-24 lg:top-[58%] lg:right-3 lg:bottom-auto lg:-translate-y-1/2 lg:gap-3 xl:right-5",
        className,
      )}
    >
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          title="Chat on WhatsApp"
          className={cn(base, "bg-gradient-to-br from-[#1B8A3B] to-[#25D366]")}
        >
          <WhatsAppIcon className="size-5 sm:size-6" />
        </a>
      ) : null}
      {msgHref ? (
        <a
          href={msgHref}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on Messenger"
          title="Chat on Messenger"
          className={cn(base, "bg-gradient-to-br from-[#006AFF] via-[#8E2DE2] to-[#E9407A]")}
        >
          <MessengerIcon className="size-5 sm:size-6" />
        </a>
      ) : null}
    </div>
  );
}
