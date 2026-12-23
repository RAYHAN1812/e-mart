import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import type { Brand } from "@/config/brand";
import { contactLines } from "@/lib/brand/contact-lines";
import { cn } from "@/lib/utils";

const icons = { phone: Phone, whatsapp: MessageCircle, email: Mail, address: MapPin, hours: Clock };

/** Phone, WhatsApp, email, address and opening hours. The first three open the right app when tapped. */
export function ContactList({
  brand,
  className,
  iconClassName,
  textClassName,
  linkClassName,
}: {
  brand: Pick<Brand, "contact">;
  className?: string;
  iconClassName?: string;
  /** Every line, with or without a link. */
  textClassName?: string;
  linkClassName?: string;
}) {
  return (
    <ul className={className}>
      {contactLines(brand).map(({ kind, text, href }) => {
        const Icon = icons[kind];
        return (
          <li key={kind} className="flex items-start gap-3">
            <Icon className={cn("mt-0.5 size-4 shrink-0", iconClassName)} aria-hidden="true" />
            {href ? (
              <a href={href} className={cn("min-w-0 break-words", textClassName, linkClassName)}>
                {text}
              </a>
            ) : (
              <span className={cn("min-w-0 break-words", textClassName)}>{text}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
