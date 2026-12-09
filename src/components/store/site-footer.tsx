import Link from "next/link";
import { Clock, Mail, MapPin, MessageCircle, Phone } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getNavigation } from "@/lib/content/queries";
import { BackToTop } from "./back-to-top";

const groups = [
  ["footer_shop", "কেনাকাটা"],
  ["footer_help", "সহায়তা"],
  ["footer_company", "প্রতিষ্ঠান"],
] as const;

const paymentMarks = ["ক্যাশ অন ডেলিভারি", "বিকাশ", "নগদ", "রকেট", "ভিসা", "মাস্টারকার্ড"];

export async function SiteFooter() {
  const [brand, nav] = await Promise.all([getBrand(), getNavigation()]);
  const year = 2026;
  const socials = (
    [
      ["ফেসবুক", brand.social.facebook],
      ["ইনস্টাগ্রাম", brand.social.instagram],
      ["ইউটিউব", brand.social.youtube],
      ["টিকটক", brand.social.tiktok],
    ] as const
  ).filter(([, url]) => url);
  const contact = [
    brand.contact.phone ? { icon: Phone, text: brand.contact.phone, href: `tel:${brand.contact.phone}` } : null,
    brand.contact.whatsapp
      ? {
          icon: MessageCircle,
          text: `হোয়াটসঅ্যাপ ${brand.contact.whatsapp}`,
          href: `https://wa.me/${brand.contact.whatsapp.replace(/\D/g, "")}`,
        }
      : null,
    { icon: Mail, text: brand.contact.email, href: `mailto:${brand.contact.email}` },
    { icon: MapPin, text: brand.contact.address },
    { icon: Clock, text: brand.contact.hours },
  ].filter(Boolean) as { icon: typeof Phone; text: string; href?: string }[];

  return (
    <footer className="relative mt-24 overflow-hidden rounded-t-[2.5rem] bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-[1440px] gap-12 px-4 pt-16 pb-10 sm:px-6 lg:grid-cols-[1.2fr_2fr]">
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
            <ul className="flex flex-wrap gap-2" aria-label="আমাদের ফলো করুন">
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

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="flex flex-col gap-4 border-t border-primary-foreground/15 py-6 sm:flex-row sm:items-center sm:justify-between">
          <ul className="flex flex-wrap gap-2" aria-label="পেমেন্টের উপায়">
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

      <div className="relative bg-black/20">
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-4 text-xs text-primary-foreground/70 sm:flex-row sm:justify-between sm:px-6">
          <p>
            © {year} {brand.legalName}. সর্বস্বত্ব সংরক্ষিত।
          </p>
          <p>সব দাম বাংলাদেশি টাকায় (৳)</p>
        </div>
      </div>
    </footer>
  );
}
