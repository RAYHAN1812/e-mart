import Link from "next/link";
import { Banknote, CreditCard, Headphones, RotateCcw, Truck } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getCategories } from "@/lib/catalog/queries";
import { getBanners, getNavigation } from "@/lib/content/queries";
import { CategoryMenu } from "./category-menu";
import { HeaderActions } from "./header-actions";
import { MobileMenu } from "./mobile-menu";
import { SearchBox } from "./search-box";
import { StickyHeader } from "./sticky-header";
import { cn } from "@/lib/utils";

export async function SiteHeader() {
  const [brand, categories, nav, promo] = await Promise.all([
    getBrand(),
    getCategories(),
    getNavigation(),
    getBanners("promo_strip"),
  ]);
  const headerNav = nav.filter((n) => n.menu === "header");
  const messages = [
    ...promo.map((p) =>
      p.link_url ? (
        <Link key={p.id} href={p.link_url} className="underline-offset-4 hover:underline">
          {p.title}
        </Link>
      ) : (
        p.title
      ),
    ),
    "৬৪ জেলায় ক্যাশ অন ডেলিভারি",
    "বিকাশ, নগদ, রকেট বা কার্ডে পেমেন্ট",
    "যোগ্য পণ্যে সহজ রিটার্ন",
  ];
  const icons = [Truck, Banknote, CreditCard, RotateCcw];
  return (
    <>
      <div className="relative z-50 bg-primary text-primary-foreground">
        <ul className="mx-auto flex max-w-7xl items-center justify-center gap-8 px-4 py-2 text-[13px] sm:px-6 lg:justify-between">
          {messages.slice(0, 4).map((m, i) => {
            // Promo messages take the truck; the fixed service lines follow in order.
            const Icon = i < promo.length ? Truck : (icons[i - promo.length + 1] ?? Truck);
            return (
              <li
                key={i}
                className={cn("items-center gap-2 text-primary-foreground/90", i === 0 ? "flex" : "hidden lg:flex")}
              >
                <Icon className="size-4 shrink-0 text-accent" aria-hidden="true" />
                {m}
              </li>
            );
          })}
        </ul>
      </div>
      <StickyHeader>
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-3 transition-[padding] duration-300 group-data-[scrolled]/header:py-2 sm:gap-6 sm:px-6 lg:py-4">
          <MobileMenu categories={categories} brandName={brand.name} />
          <Link
            href="/"
            aria-label={`${brand.name} হোম`}
            className="shrink-0 transition-transform duration-300 hover:-rotate-2"
          >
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
        <nav aria-label="প্রধান মেনু" className="hidden lg:block">
          <div className="mx-auto flex max-w-7xl items-center gap-7 px-6 pb-3 text-sm transition-[padding] duration-300 group-data-[scrolled]/header:pb-2">
            <CategoryMenu categories={categories} />
            <ul className="flex items-center gap-6">
              {headerNav.map((n) => (
                <li key={n.id}>
                  <Link
                    href={n.url}
                    className="relative block py-2 text-muted-foreground transition-colors after:absolute after:inset-x-0 after:bottom-1 after:h-0.5 after:origin-left after:scale-x-0 after:rounded-full after:bg-accent after:transition-transform after:duration-300 hover:text-foreground hover:after:scale-x-100"
                  >
                    {n.label}
                  </Link>
                </li>
              ))}
            </ul>
            <div className="ml-auto flex items-center gap-5 text-muted-foreground">
              <Link href="/track-order" className="transition-colors hover:text-foreground">
                অর্ডার ট্র্যাক করুন
              </Link>
              {brand.contact.phone ? (
                <a href={`tel:${brand.contact.phone}`} className="flex items-center gap-2 hover:text-foreground">
                  <Headphones className="size-4" aria-hidden="true" />
                  {brand.contact.phone}
                </a>
              ) : null}
            </div>
          </div>
        </nav>
      </StickyHeader>
    </>
  );
}
