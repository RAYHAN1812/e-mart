import Link from "next/link";
import { Headphones } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getCategories } from "@/lib/catalog/queries";
import { getNavigation } from "@/lib/content/queries";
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
  const [brand, categories, nav] = await Promise.all([getBrand(), getCategories(), getNavigation()]);
  // Up to three category buttons chosen in admin Categories; until one is chosen, the first three top categories.
  const topLevel = categories.filter((c) => !c.parent_id);
  const chosen = topLevel.filter((c) => c.show_in_nav);
  const navCats = (chosen.length ? chosen : topLevel).slice(0, 3);
  const headerNav = nav.filter((n) => n.menu === "header");
  const roots = categories.filter((c) => !c.parent_id).map((c) => ({ slug: c.slug, name: c.name }));
  return (
    <>
      <aside aria-label="Announcement" className="border-y border-black/30 bg-white text-black">
        <div className="mx-auto flex min-h-10 max-w-[1440px] items-center justify-center gap-6 px-4 py-1.5 text-center text-xs font-medium sm:px-6 sm:text-sm md:justify-between">
          <p className="flex-1 leading-snug md:flex-none">
            Cash on Delivery Available in All 64 Districts
            <span className="mx-2 hidden text-black/40 sm:inline" aria-hidden="true">
              |
            </span>
            <span className="block sm:inline">বাংলাদেশের ৬৪টি জেলায় ক্যাশ অন ডেলিভারি সুবিধা রয়েছে।</span>
          </p>
          <ul className="hidden shrink-0 items-center gap-5 md:flex">
            <li>
              <Link href="/track-order" className="hover:underline">
                Track your order
              </Link>
            </li>
            <li>
              <Link href="/faq" className="hover:underline">
                Help
              </Link>
            </li>
            {brand.contact.phone ? (
              <li>
                <a href={`tel:${brand.contact.phone}`} className="flex items-center gap-1 hover:underline">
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
        <nav aria-label="Categories" className="flex gap-2 overflow-x-auto px-4 pb-2.5 lg:hidden">
          {navCats.map((c) => (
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
