import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getNavigation } from "@/lib/content/queries";

const groups = [
  ["footer_shop", "Shop"],
  ["footer_help", "Help"],
  ["footer_company", "Company"],
] as const;

const paymentMarks = ["Cash on delivery", "bKash", "Nagad", "Rocket", "Cards"];

export async function SiteFooter() {
  const [brand, nav] = await Promise.all([getBrand(), getNavigation()]);
  const year = 2026;
  return (
    <footer className="mt-24 bg-primary text-primary-foreground">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.3fr_2fr]">
        <div className="space-y-4">
          <BrandLogo brand={brand} inverted />
          <p className="max-w-sm text-sm text-primary-foreground/75">{brand.tagline}</p>
          <address className="space-y-1 text-sm text-primary-foreground/75 not-italic">
            <p>{brand.contact.address}</p>
            {brand.contact.phone ? <p>Phone: {brand.contact.phone}</p> : null}
            <p>Email: {brand.contact.email}</p>
            <p>{brand.contact.hours}</p>
          </address>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {groups.map(([menu, title]) => {
            const items = nav.filter((n) => n.menu === menu);
            if (!items.length) return null;
            return (
              <nav key={menu} aria-label={title}>
                <h2 className="mb-3 text-sm font-semibold">{title}</h2>
                <ul className="space-y-2 text-sm text-primary-foreground/75">
                  {items.map((n) => (
                    <li key={n.id}>
                      <Link href={n.url} className="hover:text-primary-foreground">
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
      <div className="border-t border-primary-foreground/15">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-5 text-xs text-primary-foreground/70 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © {year} {brand.legalName}
          </p>
          <ul className="flex flex-wrap gap-2" aria-label="Payment methods">
            {paymentMarks.map((m) => (
              <li key={m} className="rounded border border-primary-foreground/25 px-2 py-1">
                {m}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </footer>
  );
}
