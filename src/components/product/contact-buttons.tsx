import { MessageCircle, MessagesSquare } from "lucide-react";
import { cn } from "@/lib/utils";

/** wa.me wants the number with country code and no symbols: 01XXXXXXXXX becomes 8801XXXXXXXXX. */
export function whatsappLink(number: string, text: string): string | null {
  const digits = number.replace(/\D/g, "");
  if (digits.length < 10) return null;
  const full = digits.startsWith("880") ? digits : digits.startsWith("0") ? `88${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

type Props = { whatsapp: string; messenger: string | null; productName: string };

/** Chat buttons under the price. Numbers and links come from admin Settings; there is no call button. */
export function ContactButtons({ whatsapp, messenger, productName }: Props) {
  const wa = whatsappLink(whatsapp, `Hello, I want to ask about: ${productName}`);
  if (!wa && !messenger) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#1FAF54] px-5 text-sm font-semibold text-white transition-transform active:scale-95"
        >
          <MessageCircle className="size-5" aria-hidden="true" />
          WhatsApp
        </a>
      ) : null}
      {messenger ? (
        <a
          href={messenger}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#0A7CFF] px-5 text-sm font-semibold text-white transition-transform active:scale-95"
        >
          <MessagesSquare className="size-5" aria-hidden="true" />
          Messenger
        </a>
      ) : null}
    </div>
  );
}

/** Icon-only chat buttons on the right edge, for package products. Kept clear of the phone buy bar. */
export function ContactFloat({ whatsapp, messenger, productName, className }: Props & { className?: string }) {
  const wa = whatsappLink(whatsapp, `Hello, I want to ask about: ${productName}`);
  if (!wa && !messenger) return null;
  const base = "grid size-12 place-items-center rounded-full text-white shadow-lg transition-transform active:scale-95";
  return (
    <div className={cn("fixed right-3 bottom-40 z-30 flex flex-col gap-3 lg:top-1/2 lg:bottom-auto", className)}>
      {wa ? (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on WhatsApp"
          className={cn(base, "bg-[#1FAF54]")}
        >
          <MessageCircle className="size-6" aria-hidden="true" />
        </a>
      ) : null}
      {messenger ? (
        <a
          href={messenger}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="Chat on Messenger"
          className={cn(base, "bg-[#0A7CFF]")}
        >
          <MessagesSquare className="size-6" aria-hidden="true" />
        </a>
      ) : null}
    </div>
  );
}
