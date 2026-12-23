import type { Brand } from "@/config/brand";
import { whatsappLink } from "@/lib/whatsapp";

export type ContactLine = {
  kind: "phone" | "whatsapp" | "email" | "address" | "hours";
  text: string;
  /** Opens the phone, WhatsApp or mail app. */
  href?: string;
};

/** How a customer can reach the shop. Comes from Admin > Settings, so every page shows the same details. */
export function contactLines({ contact: c }: Pick<Brand, "contact">): ContactLine[] {
  const lines: ContactLine[] = [];
  if (c.phone) lines.push({ kind: "phone", text: `Phone: ${c.phone}`, href: `tel:${c.phone.replace(/[^\d+]/g, "")}` });
  if (c.whatsapp)
    lines.push({ kind: "whatsapp", text: `WhatsApp: ${c.whatsapp}`, href: whatsappLink(c.whatsapp) ?? undefined });
  if (c.email) lines.push({ kind: "email", text: `Email: ${c.email}`, href: `mailto:${c.email}` });
  if (c.address) lines.push({ kind: "address", text: `Address: ${c.address}` });
  if (c.hours) lines.push({ kind: "hours", text: `Hours: ${c.hours}` });
  return lines;
}
