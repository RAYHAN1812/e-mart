import { siteTextValue } from "@/components/site-text";
import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { getBrand } from "@/lib/brand/get-brand";
import { getCategories } from "@/lib/catalog/queries";
import { getBanners, getNavigation, type Banner } from "@/lib/content/queries";
import { getUiSettings } from "@/lib/ui-settings/get";
import { cn } from "@/lib/utils";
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
export async function SiteHeader({
  announcements,
}: {
  /** Shown instead of the published announcements: the preview in admin Content. */
  announcements?: Banner[];
}) {
  const [brand, categories, nav, strips, ui] = await Promise.all([
    getBrand(),
    getCategories(),
    getNavigation(),
    announcements ?? getBanners("promo_strip"),
    getUiSettings(),
  ]);
  const searchHint = (await siteTextValue("header.search_placeholder")) ?? "";
  const lines = ui.ticker.text
    ? [{ text: ui.ticker.text }]
    : strips.filter((s) => s.title?.trim()).map((s) => ({ text: s.title.trim(), href: s.link_url }));
  // Up to three category buttons chosen in admin Categories; until one is chosen, the first three top categories.
  // They show in the desktop green bar only: the mobile category strip is intentionally not shown (owner's request).
  const topLevel = categories.filter((c) => !c.parent_id);
  const chosen = topLevel.filter((c) => c.show_in_nav);
  const navCats = (chosen.length ? chosen : topLevel).slice(0, 3);
  const h = ui.header;
  const headerNav = h.links ?? nav.filter((n) => n.menu === "header");
  const roots = categories.filter((c) => !c.parent_id).map((c) => ({ slug: c.slug, name: c.name }));
  const menu = <MobileMenu categories={categories} brandName={brand.name} links={h.links ?? []} />;
  const logo = (
    <Link
      href="/"
      aria-label={`${brand.name} home`}
      className={cn("site-logo", brand.logo.wordmarkUrl ? "shrink-0" : "min-w-0")}
    >
      <BrandLogo brand={brand} />
    </Link>
  );
  const search = h.search ? (
    <SearchBox className="hidden min-w-0 flex-1 md:block" categories={roots} placeholder={searchHint} />
  ) : null;
  return (
    <>
      <AnnouncementBar lines={lines} phone={brand.contact.phone} ticker={ui.ticker} />
      {h.hidden ? null : (
        <StickyHeader
          sticky={h.sticky}
          colors={
            {
              ...(h.bg ? { backgroundColor: h.bg } : {}),
              ...(h.color ? { color: h.color, "--header-text": h.color } : {}),
              "--logo-m": h.logoMobile / 100,
              "--logo-d": h.logoDesktop / 100,
              "--header-m": `${h.heightMobile}px`,
              "--header-d": `${h.heightDesktop}px`,
            } as React.CSSProperties
          }
        >
          <div
            className={cn(
              "site-header-row mx-auto max-w-[1440px] items-center gap-3 px-4 py-2.5 sm:gap-5 sm:px-6",
              h.layout === "center" ? "grid grid-cols-[1fr_auto_1fr]" : "flex",
            )}
          >
            {h.layout === "center" ? (
              <>
                <div className="flex min-w-0 items-center gap-3">
                  {menu}
                  {search}
                </div>
                {logo}
              </>
            ) : (
              <>
                {menu}
                {logo}
                {search}
              </>
            )}
            <div className={cn("ml-auto", h.search && h.layout === "left" && "md:ml-0")}>
              <HeaderActions />
            </div>
          </div>
          {h.search ? (
            <div className="px-4 pb-2.5 md:hidden">
              <SearchBox label="Search products on mobile" placeholder={searchHint} />
            </div>
          ) : null}
          {h.nav ? (
            <nav
              aria-label="Main"
              className="hidden bg-primary text-primary-foreground lg:block"
              style={{
                ...(h.navBg ? { backgroundColor: h.navBg } : {}),
                ...(h.navColor ? { color: h.navColor } : {}),
              }}
            >
              <div className="mx-auto flex h-10 max-w-[1440px] items-center gap-6 px-6 text-sm">
                {h.categories ? <CategoryMenu categories={categories} /> : null}
                <ul
                  className={cn(
                    "flex min-w-0 flex-1 items-center gap-5 overflow-hidden",
                    h.navAlign === "center" && "justify-center-safe",
                    h.navAlign === "right" && "justify-end-safe",
                  )}
                >
                  {[
                    ...(h.categories ? navCats.map((c) => ({ label: c.name, url: `/c/${c.slug}` })) : []),
                    ...headerNav,
                  ].map((l, i) => (
                    <li key={i}>
                      <Link href={l.url} className="whitespace-nowrap opacity-90 hover:underline hover:opacity-100">
                        {l.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            </nav>
          ) : null}
        </StickyHeader>
      )}
    </>
  );
}
