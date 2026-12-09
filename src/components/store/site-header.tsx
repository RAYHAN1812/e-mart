import Link from "next/link";
import { Truck } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getCategories } from "@/lib/catalog/queries";
import { getBanners, getNavigation } from "@/lib/content/queries";
import { HeaderActions } from "./header-actions";
import { MobileMenu } from "./mobile-menu";
import { SearchBox } from "./search-box";

export async function SiteHeader() {
  const [brand, categories, nav, promo] = await Promise.all([
    getBrand(),
    getCategories(),
    getNavigation(),
    getBanners("promo_strip"),
  ]);
  const headerNav = nav.filter((n) => n.menu === "header");
  const announcement = promo[0];
  return (
    <header className="relative z-40 bg-background">
      {announcement ? (
        <div className="bg-primary pb-3 text-primary-foreground awning-edge">
          <p className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-center text-[13px] sm:text-sm">
            <Truck className="size-4 shrink-0" aria-hidden="true" />
            {announcement.link_url ? (
              <Link href={announcement.link_url} className="underline-offset-4 hover:underline">
                {announcement.title}
              </Link>
            ) : (
              announcement.title
            )}
          </p>
        </div>
      ) : null}
      <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 sm:gap-6 sm:px-6 lg:py-4">
        <MobileMenu categories={categories} brandName={brand.name} />
        <Link href="/" aria-label={`${brand.name} home`} className="shrink-0">
          <BrandLogo brand={brand} />
        </Link>
        <SearchBox className="hidden flex-1 md:block" />
        <div className="ml-auto md:ml-0">
          <HeaderActions />
        </div>
      </div>
      <div className="px-4 pb-3 md:hidden">
        <SearchBox />
      </div>
      {headerNav.length ? (
        <nav aria-label="Main" className="hidden border-y lg:block">
          <ul className="mx-auto flex max-w-7xl items-center gap-7 px-6 text-sm">
            <li>
              <Link href="/categories" className="block py-3 font-medium">
                All categories
              </Link>
            </li>
            {headerNav.map((n) => (
              <li key={n.id}>
                <Link href={n.url} className="block py-3 text-muted-foreground transition-colors hover:text-foreground">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      ) : null}
    </header>
  );
}
