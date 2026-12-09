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
  const promoLine = promo[0];
  return (
    <>
      <aside aria-label="ঘোষণা" className="border-b bg-surface text-xs text-muted-foreground">
        <div className="mx-auto flex h-8 max-w-[1440px] items-center justify-between gap-4 px-4 sm:px-6">
          <p className="flex min-w-0 items-center gap-1.5 truncate">
            <Truck className="size-3.5 shrink-0 text-primary" aria-hidden="true" />
            {promoLine?.link_url ? (
              <Link href={promoLine.link_url} className="truncate hover:text-primary hover:underline">
                {promoLine.title}
              </Link>
            ) : (
              <span className="truncate">{promoLine?.title ?? "৬৪ জেলায় ক্যাশ অন ডেলিভারি"}</span>
            )}
          </p>
          <ul className="hidden shrink-0 items-center gap-5 md:flex">
            <li>৬৪ জেলায় ক্যাশ অন ডেলিভারি</li>
            <li>
              <Link href="/track-order" className="hover:text-primary hover:underline">
                অর্ডার ট্র্যাক করুন
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:text-primary hover:underline">
                সাহায্য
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
          <Link href="/" aria-label={`${brand.name} হোম`} className="shrink-0">
            <BrandLogo brand={brand} />
          </Link>
          <SearchBox className="hidden flex-1 md:block" categories={roots} />
          <div className="ml-auto md:ml-0">
            <HeaderActions />
          </div>
        </div>
        <div className="px-4 pb-2.5 md:hidden">
          <SearchBox label="মোবাইলে পণ্য খুঁজুন" />
        </div>
        <nav aria-label="প্রধান মেনু" className="hidden bg-primary text-primary-foreground lg:block">
          <div className="mx-auto flex h-10 max-w-[1440px] items-center gap-6 px-6 text-sm">
            <CategoryMenu categories={categories} />
            <ul className="flex min-w-0 items-center gap-5 overflow-hidden">
              <li>
                <Link
                  href="/offers"
                  className="rounded bg-accent px-2 py-0.5 font-semibold whitespace-nowrap text-accent-foreground hover:bg-accent/90"
                >
                  আজকের অফার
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
                  নতুন এসেছে
                </Link>
              </li>
              <li>
                <Link
                  href="/products?sort=best"
                  className="whitespace-nowrap text-primary-foreground/90 hover:text-white hover:underline"
                >
                  বেস্ট সেলার
                </Link>
              </li>
            </ul>
          </div>
        </nav>
      </StickyHeader>
    </>
  );
}
