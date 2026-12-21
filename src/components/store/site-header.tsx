import { siteTextValue } from "@/components/site-text";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getCategories } from "@/lib/catalog/queries";
import { navButtons } from "@/lib/catalog/nav";
import { getBanners, getNavigation } from "@/lib/content/queries";
import { getUiSettings } from "@/lib/ui-settings/get";
import { AnnouncementBar } from "./announcement-bar";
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
  const [brand, categories, nav, strips, ui] = await Promise.all([
    getBrand(),
    getCategories(),
    getNavigation(),
    getBanners("promo_strip"),
    getUiSettings(),
  ]);
  const searchHint = (await siteTextValue("header.search_placeholder")) ?? undefined;
  const announcement = strips[0]?.title?.trim() || undefined;
  // The desktop green bar keeps the full choice; only the mobile chip strip leaves out the hidden categories
  // (src/config/hidden-categories.ts), whose /c/ pages and products are untouched.
  const navCats = navButtons(categories);
  const chipCats = navButtons(categories, { hideHidden: true });
  const headerNav = nav.filter((n) => n.menu === "header");
  const roots = categories.filter((c) => !c.parent_id).map((c) => ({ slug: c.slug, name: c.name }));
  return (
    <>
      <AnnouncementBar text={ui.ticker.text || announcement} phone={brand.contact.phone} ticker={ui.ticker} />
      <StickyHeader>
        <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-2.5 sm:gap-5 sm:px-6">
          <MobileMenu categories={categories} brandName={brand.name} />
          <Link href="/" aria-label={`${brand.name} home`} className="shrink-0">
            <BrandLogo brand={brand} />
          </Link>
          <SearchBox className="hidden flex-1 md:block" categories={roots} placeholder={searchHint} />
          <div className="ml-auto md:ml-0">
            <HeaderActions />
          </div>
        </div>
        <div className="px-4 pb-2.5 md:hidden">
          <SearchBox label="Search products on mobile" placeholder={searchHint} />
        </div>
        <nav aria-label="Categories" className="mobile-cat-chips flex gap-2 overflow-x-auto px-4 pb-2.5 lg:hidden">
          {chipCats.map((c) => (
            <Link
              key={c.slug}
              href={`/c/${c.slug}`}
              className="shrink-0 rounded-full bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground"
            >
              {c.name}
            </Link>
          ))}
        </nav>
        <nav aria-label="Main" className="hidden bg-primary text-primary-foreground lg:block">
          <div className="mx-auto flex h-10 max-w-[1440px] items-center gap-6 px-6 text-sm">
            <CategoryMenu categories={categories} />
            <ul className="flex min-w-0 items-center gap-5 overflow-hidden">
              {navCats.map((c) => (
                <li key={c.slug}>
                  <Link
                    href={`/c/${c.slug}`}
                    className="whitespace-nowrap text-primary-foreground/90 hover:text-white hover:underline"
                  >
                    {c.name}
                  </Link>
                </li>
              ))}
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
            </ul>
          </div>
        </nav>
      </StickyHeader>
    </>
  );
}
