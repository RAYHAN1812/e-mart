import Link from "next/link";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getNavigation } from "@/lib/content/queries";
import { BackToTop } from "./back-to-top";

const groups = [
  ["footer_shop", "Shop"],
  ["footer_help", "Help"],
  ["footer_company", "Company"],
] as const;

const paymentMarks = ["Cash on delivery", "bKash", "Nagad", "Rocket", "Visa", "Mastercard"];

export async function SiteFooter() {
  const [brand, nav] = await Promise.all([getBrand(), getNavigation()]);
  const year = 2026;
  const socials = (
    [
      ["Facebook", brand.social.facebook],
      ["Instagram", brand.social.instagram],
      ["YouTube", brand.social.youtube],
      ["TikTok", brand.social.tiktok],
    ] as const
  ).filter(([, url]) => url);
  const contact = [
    brand.contact.phone ? { icon: Phone, text: brand.contact.phone, href: `tel:${brand.contact.phone}` } : null,
    brand.contact.whatsapp
      ? {
          icon: MessageCircle,
          text: `WhatsApp ${brand.contact.whatsapp}`,
          href: `https://wa.me/${brand.contact.whatsapp.replace(/\D/g, "")}`,
        }
      : null,
    { icon: Mail, text: brand.contact.email, href: `mailto:${brand.contact.email}` },
    { icon: MapPin, text: brand.contact.address },
    { icon: Clock, text: brand.contact.hours },
  ].filter(Boolean) as { icon: typeof Phone; text: string; href?: string }[];

  return (
    <footer className="relative mt-24 overflow-hidden rounded-t-[2.5rem] bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-7xl gap-12 px-4 pt-16 pb-10 sm:px-6 lg:grid-cols-[1.2fr_2fr]">
        <div className="space-y-6">
          <BrandLogo brand={brand} inverted />
          <p className="max-w-sm font-display text-2xl leading-snug font-medium tracking-[-0.01em]">{brand.tagline}</p>
          <ul className="space-y-2.5 text-sm text-primary-foreground/80">
            {contact.map(({ icon: Icon, text, href }) => (
              <li key={text} className="flex items-start gap-3">
                <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
                {href ? (
                  <a href={href} className="transition-colors hover:text-primary-foreground">
                    {text}
                  </a>
                ) : (
                  <span>{text}</span>
                )}
              </li>
            ))}
          </ul>
          {socials.length ? (
            <ul className="flex flex-wrap gap-2" aria-label="Follow us">
              {socials.map(([label, url]) => (
                <li key={label}>
                  <a
                    href={url!}
                    rel="noopener"
                    target="_blank"
                    className="inline-flex rounded-full border border-primary-foreground/25 px-3.5 py-1.5 text-sm transition-colors hover:bg-primary-foreground hover:text-primary"
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {groups.map(([menu, title]) => {
            const items = nav.filter((n) => n.menu === menu);
            if (!items.length) return null;
            return (
              <nav key={menu} aria-label={title}>
                <h2 className="mb-4 text-sm font-semibold text-accent">{title}</h2>
                <ul className="space-y-3 text-[15px] text-primary-foreground/80">
                  {items.map((n) => (
                    <li key={n.id}>
                      <Link
                        href={n.url}
                        className="inline-block transition-[color,transform] duration-300 hover:translate-x-1 hover:text-primary-foreground"
                      >
                        {n.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </nav>
            );
          })}
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-col gap-4 border-t border-primary-foreground/15 py-6 sm:flex-row sm:items-center sm:justify-between">
          <ul className="flex flex-wrap gap-2" aria-label="Payment methods">
            {paymentMarks.map((m) => (
              <li
                key={m}
                className="rounded-lg bg-primary-foreground/[0.08] px-3 py-1.5 text-xs font-medium text-primary-foreground/85"
              >
                {m}
              </li>
            ))}
          </ul>
          <BackToTop />
        </div>
      </div>

      {/* Oversized wordmark: outlined, filling with the accent colour on hover. */}
      <div className="pointer-events-none mx-auto max-w-7xl px-4 select-none sm:px-6" aria-hidden="true">
        <p className="pointer-events-auto -mb-[0.22em] font-display text-[26vw] leading-none font-medium tracking-[-0.05em] text-transparent transition-colors duration-700 [-webkit-text-stroke:1px_rgb(255_255_255/0.22)] hover:text-accent/90 lg:text-[19rem]">
          {brand.name}
        </p>
      </div>

      <div className="relative bg-black/20">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-primary-foreground/70 sm:flex-row sm:justify-between sm:px-6">
          <p>
            © {year} {brand.legalName}. All rights reserved.
          </p>
          <p>All prices in Bangladeshi taka (৳)</p>
        </div>
      </div>
    </footer>
  );
}
