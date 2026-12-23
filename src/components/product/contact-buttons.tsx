import { langOf } from "@/lib/bn";
import { styleCss, type TextStyle } from "@/lib/catalog/text-style";
import { buttonColors, buttonShape, defaultUiSettings, type UiSettings } from "@/lib/ui-settings/schema";
import { cn } from "@/lib/utils";
import { whatsappLink } from "@/lib/whatsapp";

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

function PhoneIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.02-.24c1.12.37 2.33.57 3.57.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02l-2.2 2.2Z" />
    </svg>
  );
}

/** tel: link for a shop phone number; null when there is no usable number. */
export function telLink(number: string): string | null {
  const digits = number.replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 6 ? `tel:${digits}` : null;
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
  /** Shop phone for the call button. */
  phone?: string | null;
  /** Colours and call label set by the owner in admin Settings. */
  buttons?: UiSettings["buttons"];
};

/**
 * Full-width WhatsApp, Messenger and Call buttons that follow the order and cart buttons.
 * Numbers, links and colours come from admin Settings. The parent lays them out (they are siblings in its grid).
 */
export function ContactButtons({
  whatsapp,
  messenger,
  productName,
  whatsappStyle,
  messengerStyle,
  phone,
  buttons,
}: Props) {
  const labels = buttons ?? defaultUiSettings.buttons;
  // Blank in Settings means: no such button. A product's own text still brings it back for that product.
  const waPrefix = whatsappStyle?.text || labels.whatsappLabel;
  const msgLabel = messengerStyle?.text || labels.messengerLabel;
  const callLabel = labels.callLabel;
  const wa =
    whatsappStyle?.hidden || !waPrefix ? null : whatsappLink(whatsapp, `Hello, I want to ask about: ${productName}`);
  const msgHref = messengerStyle?.hidden || !msgLabel ? null : messenger;
  const shownPhone = displayPhone(whatsapp);
  const callHref = phone ? telLink(phone) : null;
  if (!wa && !msgHref && !callHref) return null;
  return (
    <>
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="pbtn inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#187A34] to-[#1B883A] px-5 py-2.5 font-sans text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98] sm:text-base"
          style={{
            ...buttonColors(buttons?.whatsapp),
            ...buttonShape(buttons?.shape),
            ...styleCss({ ...whatsappStyle, bg: undefined, align: undefined }),
          }}
        >
          <WhatsAppIcon className="size-5 shrink-0" />
          <span className="tabular">{[waPrefix, shownPhone].filter(Boolean).join(": ")}</span>
        </a>
      ) : null}
      {msgHref ? (
        <a
          href={msgHref}
          target="_blank"
          rel="noopener noreferrer"
          className="pbtn inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-gradient-to-r from-[#006AFF] via-[#8E2DE2] to-[#D6296A] px-5 py-2.5 font-sans text-sm font-semibold text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98] sm:text-base"
          style={{
            ...buttonColors(buttons?.messenger),
            ...buttonShape(buttons?.shape),
            ...styleCss({ ...messengerStyle, bg: undefined, align: undefined }),
          }}
        >
          <MessengerIcon className="size-5 shrink-0" />
          <span lang={langOf(msgLabel)}>{msgLabel}</span>
        </a>
      ) : null}
      {callHref && callLabel ? (
        <a
          href={callHref}
          className="pbtn inline-flex min-h-12 w-full items-center justify-center gap-2.5 rounded-xl bg-primary px-5 py-2.5 font-sans text-sm font-semibold text-primary-foreground shadow-sm transition-all hover:brightness-110 active:scale-[0.98] sm:text-base"
          style={{ ...buttonColors(buttons?.call), ...buttonShape(buttons?.shape) }}
        >
          <PhoneIcon className="size-5 shrink-0" />
          <span lang={langOf(callLabel)}>{callLabel}</span>
        </a>
      ) : null}
    </>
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
  buttons,
  className,
}: Props & { className?: string }) {
  const labels = buttons ?? defaultUiSettings.buttons;
  const wa =
    whatsappStyle?.hidden || !(whatsappStyle?.text || labels.whatsappLabel)
      ? null
      : whatsappLink(whatsapp, `Hello, I want to ask about: ${productName}`);
  const msgHref = messengerStyle?.hidden || !(messengerStyle?.text || labels.messengerLabel) ? null : messenger;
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
          style={buttonColors(buttons?.whatsapp)}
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
          style={buttonColors(buttons?.messenger)}
        >
          <MessengerIcon className="size-5 sm:size-6" />
        </a>
      ) : null}
    </div>
  );
}
