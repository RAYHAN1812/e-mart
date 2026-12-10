import Link from "next/link";
import { Headphones, Truck } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getCategories } from "@/lib/catalog/queries";
import { getBanners, getNavigation } from "@/lib/content/queries";
import { CategoryMenu } from "./category-menu";
import { HeaderActions } from "./header-actions";
import { MobileMenu } from "./mobile-menu";
import { SearchBox } from "./search-box";
import { StickyHeader } from "./sticky-header";

/**
 * Marketplace-style header: a slim service bar, a white bar with the logo, a wide search with a
 * category picker and the account and cart, then a green bar with categories and shop links.
 */
export async function SiteHeader() {
  const [brand, categories, nav, promo] = await Promise.all([
    getBrand(),
    getCategories(),
    getNavigation(),
    getBanners("promo_strip"),
  ]);
  const headerNav = nav.filter((n) => n.menu === "header");
  const roots = categories.filter((c) => !c.parent_id).map((c) => ({ slug: c.slug, name: c.name }));
  const welcome =
    brand.announcement ||
    `Welcome to ${brand.name}. Bangladesh's trusted online shop. Cash on delivery nationwide (delivery guaranteed within 48 to 72 hours). ${brand.contact.hours}.${brand.contact.phone ? ` Hotline: ${brand.contact.phone}` : ""}`;
  const announcement = [welcome, ...promo.map((p) => p.title).filter(Boolean)].join("   •   ");
  return (
    <>
      <aside aria-label="Announcement" className="border-b bg-surface text-xs text-muted-foreground">
        <div className="mx-auto flex h-8 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <div className="relative min-w-0 flex-1 overflow-hidden">
            <p className="sr-only">{announcement}</p>
            <div className="marquee-track [--marquee-speed:35s]" aria-hidden="true">
              {[0, 1].map((n) => (
                <span key={n} className="flex shrink-0 items-center gap-1.5 pr-16 whitespace-nowrap">
                  <Truck className="size-3.5 shrink-0 text-primary" />
                  {announcement}
                </span>
              ))}
            </div>
          </div>
          <ul className="hidden shrink-0 items-center gap-5 md:flex">
            <li>Cash on delivery in all 64 districts</li>
            <li>
              <Link href="/track-order" className="hover:text-primary hover:underline">
                Track your order
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:text-primary hover:underline">
                Help
              </Link>
            </li>
            {brand.contact.phone ? (
              <li>
                <a href={`tel:${brand.contact.phone}`} className="flex items-center gap-1 hover:text-primary">
                  <Headphones className="size-3.5" aria-hidden="true" />
                  {brand.contact.phone}
                </a>
              </li>
            ) : null}
          </ul>
        </div>
      </aside>
      <StickyHeader>
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-2.5 sm:gap-5 sm:px-6">
          <MobileMenu categories={categories} brandName={brand.name} />
          <Link href="/" aria-label={`${brand.name} home`} className="shrink-0">
            <BrandLogo brand={brand} />
          </Link>
          <SearchBox className="hidden flex-1 md:block" categories={roots} />
          <div className="ml-auto md:ml-0">
            <HeaderActions />
          </div>
        </div>
        <div className="px-4 pb-2.5 md:hidden">
          <SearchBox label="Search products on mobile" />
        </div>
        <nav aria-label="Main" className="hidden bg-primary text-primary-foreground lg:block">
          <div className="mx-auto flex h-10 max-w-[1440px] items-center gap-6 px-6 text-sm">
            <CategoryMenu categories={categories} />
            <ul className="flex min-w-0 items-center gap-5 overflow-hidden">
              <li>
                <Link
                  href="/offers"
                  className="rounded bg-accent px-2 py-0.5 font-semibold whitespace-nowrap text-accent-foreground hover:bg-accent/90"
                >
                  Today’s offers
                </Link>
              </li>
              {headerNav.map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.url}
                    className="whitespace-nowrap text-primary-foreground/90 hover:text-white hover:underline"
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
              <li>
                <Link
                  href="/products?sort=newest"
                  className="whitespace-nowrap text-primary-foreground/90 hover:text-white hover:underline"
                >
                  New arrivals
                </Link>
              </li>
              <li>
                <Link
                  href="/products?sort=best"
                  className="whitespace-nowrap text-primary-foreground/90 hover:text-white hover:underline"
                >
                  Best sellers
                </Link>
              </li>
            </ul>
          </div>
        </nav>
      </StickyHeader>
    </>
  );
}
