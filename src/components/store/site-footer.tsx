import { SiteText } from "@/components/site-text";
import { CookieSettingsButton } from "@/components/tracking/tracking-scripts";
import { cacheLife } from "next/cache";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getCategories } from "@/lib/catalog/queries";
import { contactLines } from "@/lib/brand/contact-lines";
import { getUiSettings } from "@/lib/ui-settings/get";
import { getTrackingConfig } from "@/lib/tracking/get-config";
import { BackToTop } from "./back-to-top";
import { ContactList } from "./contact-list";

const headingClass = "mb-4 text-sm font-semibold text-primary-foreground";
const linkClass =
  "inline-block transition-[color,transform] duration-300 hover:translate-x-1 hover:text-primary-foreground";

/** Kept for a day, so pages that are saved whole can show it. */
async function thisYear() {
  "use cache";
  cacheLife("days");
  return new Date().toLocaleDateString("en", { timeZone: "Asia/Dhaka", year: "numeric" });
}

export async function SiteFooter() {
  const [brand, categories, { footer: f }] = await Promise.all([getBrand(), getCategories(), getUiSettings()]);
  if (f.hidden) return null;
  const hidden = new Set(brand.footerHiddenCategories.map((h) => h.toLowerCase()));
  const contact = f.contact && contactLines(brand).length > 0;
  const columns = [
    { name: "Quick links", heading: f.quickHeading, links: f.quickLinks },
    { name: "Help", heading: f.helpHeading, links: f.helpLinks },
  ].filter((c) => c.links.length);
  const copyright = f.copyright.includes("{year}") ? f.copyright.replaceAll("{year}", await thisYear()) : f.copyright;
  const rootCategories = (f.categories ? categories : [])
    .filter((c) => !c.parent_id && !hidden.has(String(c.slug).toLowerCase()))
    .slice(0, 8);
  const socials = (
    [
      ["Facebook", brand.social.facebook],
      ["Instagram", brand.social.instagram],
      ["YouTube", brand.social.youtube],
      ["TikTok", brand.social.tiktok],
    ] as const
  ).filter(([, url]) => f.social && url);
  return (
    <footer
      className="relative mt-24 overflow-hidden rounded-t-[2.5rem] bg-primary text-primary-foreground"
      style={
        {
          ...(f.bg ? { "--primary": f.bg } : {}),
          ...(f.color ? { "--primary-foreground": f.color } : {}),
        } as React.CSSProperties
      }
    >
      <div className="mx-auto grid max-w-[1440px] gap-12 px-4 pt-16 pb-10 sm:px-6 lg:grid-cols-[1fr_2.7fr]">
        <div className="space-y-6">
          <BrandLogo brand={brand} inverted />
          {brand.about.trim() ? (
            <p className="max-w-sm text-[15px] leading-relaxed whitespace-pre-line text-primary-foreground/85">
              {brand.about}
            </p>
          ) : null}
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
        <div className="grid grid-cols-2 gap-8 lg:grid-cols-[1fr_1fr_1fr_1.5fr]">
          {columns.map(({ name, heading, links }) => (
            <nav key={name} aria-label={heading || name}>
              {heading ? <h2 className={headingClass}>{heading}</h2> : null}
              <ul className="space-y-3 text-[15px] text-primary-foreground/80">
                {links.map((l, i) => (
                  <li key={i}>
                    <Link href={l.url} className={linkClass}>
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          {rootCategories.length ? (
            <nav aria-label={f.categoriesHeading || "Categories"} className="col-span-2 lg:col-span-1">
              {f.categoriesHeading ? <h2 className={headingClass}>{f.categoriesHeading}</h2> : null}
              <ul className="grid grid-cols-2 gap-x-8 gap-y-3 text-[15px] text-primary-foreground/80 lg:block lg:space-y-3">
                {rootCategories.map((c) => (
                  <li key={c.id}>
                    <Link href={`/c/${c.slug}`} className={linkClass}>
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : null}
          {contact ? (
            <div className="col-span-2 lg:col-span-1">
              {f.contactHeading ? <h2 className={headingClass}>{f.contactHeading}</h2> : null}
              <ContactList
                brand={brand}
                className="space-y-2.5 text-sm text-primary-foreground/80"
                iconClassName={f.bg ? "text-primary-foreground" : "text-accent"}
                linkClassName="transition-colors hover:text-primary-foreground"
              />
            </div>
          ) : null}
        </div>
      </div>

      <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
        <div className="flex flex-col gap-4 border-t border-primary-foreground/15 py-6 text-xs text-primary-foreground/70 sm:flex-row sm:items-center sm:justify-between">
          {copyright ? <p>{copyright}</p> : null}
          {f.priceNote ? <p>{f.priceNote}</p> : null}
          <SiteText slot="footer.note" as="p" />
          <CookieSettingsButton
            gtmId={(await getTrackingConfig()).gtmId}
            className="underline underline-offset-4 hover:text-primary-foreground"
          />
          <BackToTop />
        </div>
      </div>
    </footer>
  );
}
