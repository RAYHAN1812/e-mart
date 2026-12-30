import { isHiddenCategory } from "@/config/hidden-categories";
import { SiteText } from "@/components/site-text";
import Image from "next/image";
import Link from "next/link";
import { Banknote, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { countOf } from "@/lib/bn";
import { Reveal } from "@/components/motion/reveal";
import { Countdown } from "@/components/store/countdown";
import { BannerPicture } from "@/components/store/banner-picture";
import { BannerWords, linkName, pictureAlt, withWords, type Slide } from "@/components/store/banner-words";
import { HeroSlider } from "@/components/store/hero-slider";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { ProductRail } from "@/components/store/product-grid";
import { RecommendedRail } from "@/components/store/recommended-rail";
import { SectionHeading } from "@/components/store/section-heading";
import { getBrand } from "@/lib/brand/get-brand";
import { descendantIds, getCategories, getDeliveryZones, getTrending, listProducts } from "@/lib/catalog/queries";
import { productsComeFirst } from "@/lib/content/home-order";
import { ownText } from "@/lib/content/home-texts";
import { isShopLink } from "@/lib/content/links";
import {
  getBanners,
  getHomeSections,
  getShopBrands,
  getTestimonials,
  type Banner,
  type HomeSection,
} from "@/lib/content/queries";
import { shopLook } from "@/lib/ui-settings/grid-style";
import { getUiSettings } from "@/lib/ui-settings/get";
import { slidesOf } from "@/lib/content/slides";
import { OpenAt } from "@/components/store/open-at";
import { Pagination } from "@/components/store/pagination";
import { ProductGrid } from "@/components/store/product-grid";
import { sortOptions } from "@/lib/catalog/filters";
import type { ProductSort } from "@/lib/catalog/types";
import { mediaUrl } from "@/lib/media";
import { publicEnv } from "@/lib/env";
import { formatBDT } from "@/lib/money";
import { cn } from "@/lib/utils";

/** The owner's text; blank once they emptied it (see home-texts.ts); the standard text while they never touched it. */
const text = (config: Record<string, unknown>, key: string, fallback: string) => ownText(config, key) ?? fallback;

const defaultLayout: HomeSection[] = [
  "hero",
  "categories",
  "flash_sale",
  "featured",
  "best_sellers",
  "new_arrivals",
  "trending",
  "recommended",
  "promo",
  "testimonials",
  "trust",
  "newsletter",
  "all_products",
  "social",
].map((kind, i) => ({ id: kind, kind, title: null, config: {}, position: i }) as HomeSection);

async function Hero({ banners }: { banners?: Banner[] }) {
  return (
    <>
      <HeroSlider slides={await slidesOf(banners ?? (await getBanners("hero")))} />
      <SiteText slot="home.notice" as="p" className="mx-auto mt-3 block max-w-[1440px] px-4 text-sm sm:px-6" />
    </>
  );
}

/** The owner's Product Card & Grid look, when it is for the whole shop. */
const homeLook = async () => shopLook((await getUiSettings()).grid);

/** A section the admin adds: one wide picture, with its words and link. */
function WidePicture({ title, config }: { title: string | null; config: Record<string, unknown> }) {
  const read = (key: string) => text(config, key, "") || null;
  const ratio = (w: unknown, h: unknown) => (Number(w) > 0 && Number(h) > 0 ? Number(w) / Number(h) : 4);
  const image = mediaUrl(read("image_path"), "site-media");
  if (!image) return null;
  const phoneImage = mediaUrl(read("mobile_image_path"), "site-media");
  const wide = ratio(config.image_w, config.image_h);
  const link = read("link_url");
  const slide: Slide = {
    id: image,
    title: title ?? "",
    subtitle: read("text"),
    image,
    alt: read("alt"),
    words: (["left", "center", "right"] as const).find((p) => p === config.text_position) ?? "none",
    href: link && isShopLink(link) ? link : null,
    cta: read("cta_label"),
  };
  const words = withWords(slide);
  return (
    <section
      aria-label={slide.title || slide.alt || "Offer"}
      className={cn(
        "relative isolate [aspect-ratio:var(--phone)] overflow-hidden rounded-lg bg-secondary sm:[aspect-ratio:var(--wide)]",
        words && "min-h-44 w-full",
      )}
      style={
        {
          "--wide": wide,
          "--phone": phoneImage ? ratio(config.mobile_w, config.mobile_h) : wide,
        } as React.CSSProperties
      }
    >
      <BannerPicture
        image={image}
        phoneImage={phoneImage}
        alt={pictureAlt(slide)}
        sizes="(min-width: 1440px) 1392px, 100vw"
        className="object-cover"
      />
      {words ? (
        <BannerWords title={slide.title} subtitle={slide.subtitle} cta={slide.cta} position={slide.words!} />
      ) : null}
      {slide.href ? (
        <Link href={slide.href} aria-label={linkName(slide)} className="absolute inset-0 z-10 rounded-lg" />
      ) : null}
    </section>
  );
}

async function Brands({ title }: { title: string }) {
  const brands = await getShopBrands();
  if (!brands.length) return null;
  return (
    <section>
      <SectionHeading title={title} />
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-8">
        {brands.map((b) => {
          const logo = mediaUrl(b.logo_path, "site-media");
          return (
            <li key={b.slug}>
              <Link
                href={`/products?brand=${encodeURIComponent(b.slug)}`}
                className="relative flex h-20 items-center justify-center overflow-hidden rounded-md border bg-white p-2 text-center text-sm font-semibold hover:border-primary"
              >
                {logo ? (
                  <Image
                    src={logo}
                    alt={b.name}
                    fill
                    sizes="(min-width: 1024px) 12vw, 33vw"
                    className="object-contain p-3"
                  />
                ) : (
                  <span className="line-clamp-2">{b.name}</span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

async function Categories({ title }: { title: string }) {
  const categories = await getCategories();
  const roots = categories.filter((c) => !c.parent_id && !isHiddenCategory(c.slug)).slice(0, 8);
  if (!roots.length) return null;
  const tiles = await Promise.all(
    roots.map(async (c) => {
      const { items, total } = await listProducts({
        categoryIds: descendantIds(categories, c.id),
        sort: "best",
        perPage: 1,
      });
      return { c, image: mediaUrl(c.image_path, "site-media") ?? mediaUrl(items[0]?.image_path), total };
    }),
  );
  return (
    <section>
      <SectionHeading title={title} href="/categories" linkLabel="All categories" />
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-8">
        {tiles.map(({ c, image, total }) => (
          <li key={c.id}>
            <Link
              href={`/c/${c.slug}`}
              className="group flex h-full flex-col items-center gap-2 rounded-md p-1.5 text-center hover:bg-secondary"
            >
              <span className="relative aspect-square w-full overflow-hidden rounded-md border bg-white">
                {image ? (
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 12vw, 25vw"
                    className="object-contain p-1 transition-transform duration-300 group-hover:scale-105"
                  />
                ) : null}
              </span>
              <span className="line-clamp-2 text-xs leading-tight font-medium sm:text-sm">{c.name}</span>
              <span className="hidden text-[11px] text-muted-foreground sm:block">{countOf(total, "product")}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Flash({ title }: { title: string }) {
  const { items } = await listProducts({ flashOnly: true, perPage: 10 });
  if (!items.length) return null;
  const ends = items.map((i) => i.flash_ends_at!).sort()[0];
  return (
    <section className="relative overflow-hidden rounded-lg border border-t-4 border-t-sale bg-card p-3 sm:p-5">
      <SectionHeading
        title={title}
        note="Limited stock at these prices"
        href="/flash-sale"
        aside={<Countdown endsAt={ends} />}
      />
      <ProductRail products={items} look={await homeLook()} />
    </section>
  );
}

async function Rail({ title, href, kind }: { title: string; href: string; kind: "featured" | "best" | "newest" }) {
  const { items } = await listProducts(
    kind === "featured" ? { featured: true, perPage: 10 } : { sort: kind, perPage: 10 },
  );
  if (!items.length) return null;
  return (
    <section>
      <SectionHeading title={title} href={href} />
      <ProductRail products={items} look={await homeLook()} />
    </section>
  );
}

/** A section the admin adds: products from one category (or all), in a chosen order. */
async function ProductList({ title, config }: { title: string; config: Record<string, unknown> }) {
  const slug = typeof config.category_slug === "string" && config.category_slug ? config.category_slug : undefined;
  const sort = sortOptions.some((o) => o.value === config.sort) ? (config.sort as ProductSort) : "newest";
  if (isHiddenCategory(slug)) return null;
  const { items } = await listProducts({ categorySlug: slug, sort, perPage: 10 });
  if (!items.length) return null;
  const href = slug ? `/c/${slug}` : `/products?sort=${sort}`;
  return (
    <section>
      <SectionHeading title={title} href={href} />
      <ProductRail products={items} look={await homeLook()} />
    </section>
  );
}

export const ALL_PER_PAGE = 18;

/** Every product in the shop, always shown at the end of the homepage, page by page. */
async function AllProducts({ title, page, onTop }: { title: string; page: number; onTop: boolean }) {
  const { items, total } = await listProducts({ sort: "newest", page, perPage: ALL_PER_PAGE });
  if (!items.length) return null;
  return (
    <section id="all-products" className="rounded-lg border bg-card p-3 sm:p-5">
      <OpenAt id="all-products" />
      <SectionHeading title={title} />
      <ProductGrid products={items} look={await homeLook()} first={onTop ? 4 : 0} lead={onTop ? 1 : 0} />
      <div className="mt-5">
        <Pagination page={page} total={total} perPage={ALL_PER_PAGE} basePath="/" anchor="all-products" />
      </div>
    </section>
  );
}

async function Trending({ title }: { title: string }) {
  const items = await getTrending(10);
  if (!items.length) return null;
  return (
    <section>
      <SectionHeading title={title} href="/products?sort=best" />
      <ProductRail products={items} look={await homeLook()} />
    </section>
  );
}

async function Recommended({ title }: { title: string }) {
  const { items } = await listProducts({ sort: "rating", perPage: 10 });
  if (!items.length) return null;
  return (
    <section>
      <SectionHeading title={title} />
      <RecommendedRail fallback={items} look={await homeLook()} />
    </section>
  );
}

/** Shortcut tiles into ready-made offer lists, all built from live prices and stock. */
async function Collections({ title }: { title: string }) {
  const [under, big, fresh, flash] = await Promise.all([
    listProducts({ maxPrice: 100000, inStock: true, sort: "best", perPage: 4 }),
    listProducts({ minDiscount: 30, inStock: true, sort: "discount", perPage: 4 }),
    listProducts({ sort: "newest", perPage: 4 }),
    listProducts({ flashOnly: true, perPage: 4 }),
  ]);
  const tiles = [
    { title: "Under ৳1,000", href: "/products?max=1000&stock=1", r: under },
    { title: "30% or more off", href: "/offers?discount=30", r: big },
    { title: "New arrivals", href: "/products?sort=newest", r: fresh },
    { title: "Flash sale", href: "/flash-sale", r: flash },
  ].filter((t) => t.r.items.length >= 2);
  if (!tiles.length) return null;
  return (
    <section aria-label={title || "Offer collections"} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.href} className="flex flex-col rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-lg font-bold">{t.title}</h2>
          <ul className="grid flex-1 grid-cols-2 gap-2">
            {t.r.items.slice(0, 4).map((p) => (
              <li key={p.id}>
                <Link href={`/product/${p.slug}`} className="group block">
                  <span className="relative block aspect-square overflow-hidden rounded-md bg-surface">
                    {p.image_path ? (
                      <Image
                        src={mediaUrl(p.image_path)!}
                        alt=""
                        fill
                        sizes="140px"
                        className="object-contain p-1 group-hover:scale-105"
                      />
                    ) : null}
                  </span>
                  <span className="mt-1 block text-xs max-sm:break-words sm:truncate">{p.name}</span>
                  <span className="block text-sm font-semibold">{formatBDT(p.price)}</span>
                </Link>
              </li>
            ))}
          </ul>
          <Link href={t.href} className="mt-3 text-sm font-medium text-primary hover:underline">
            View all
          </Link>
        </div>
      ))}
    </section>
  );
}

async function Testimonials({ title }: { title: string }) {
  const items = await getTestimonials();
  if (!items.length) return null;
  return (
    <section>
      <SectionHeading title={title} />
      <ul className="grid gap-4 sm:grid-cols-3">
        {items.map((t) => (
          <li key={t.id} data-reveal="" className="rounded-lg border bg-surface p-5">
            <blockquote className="leading-relaxed">“{t.body}”</blockquote>
            <p className="mt-3 text-sm text-muted-foreground">
              {t.customer_name}
              {t.location ? `, ${t.location}` : ""}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Trust({ title, config }: { title: string | null; config: Record<string, unknown> }) {
  const [zones, brand] = await Promise.all([getDeliveryZones(), getBrand()]);
  const fastest = zones.length ? zones.reduce((a, b) => (a.min_days <= b.min_days ? a : b)) : null;
  const threshold = zones.find((z) => z.free_shipping_threshold)?.free_shipping_threshold;
  const items = [
    {
      icon: Truck,
      title: text(config, "item1_title", "Delivery across Bangladesh"),
      text: text(
        config,
        "item1_text",
        fastest
          ? `${fastest.name}: ${fastest.min_days} to ${fastest.max_days} days${threshold ? `. Free delivery over ${formatBDT(threshold)}` : ""}`
          : "Delivery to all 64 districts",
      ),
    },
    {
      icon: Banknote,
      title: text(config, "item2_title", "Cash on delivery"),
      text: text(config, "item2_text", "Pay in cash when your order arrives"),
    },
    {
      icon: RotateCcw,
      title: text(config, "item3_title", "Returns and exchange"),
      text: text(config, "item3_text", "Damaged or wrong item? We take it back. See our return policy"),
    },
    {
      icon: ShieldCheck,
      title: text(config, "item4_title", "Secure checkout"),
      text: text(config, "item4_text", "Payments are verified with the provider before an order is confirmed"),
    },
  ].filter((i) => i.title || i.text);
  const heading = title ?? `Why ${brand.name}`;
  if (!items.length && !heading) return null;
  return (
    <section aria-label={heading || "About ordering here"}>
      {heading ? (
        <h2 data-reveal="" className="mb-4 font-display text-xl leading-tight font-bold sm:text-2xl">
          {heading}
        </h2>
      ) : null}
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {items.map(({ icon: Icon, title, text }, i) => (
          <li
            key={i}
            data-reveal=""
            style={{ "--i": i } as React.CSSProperties}
            className="flex gap-4 rounded-lg border bg-surface p-4"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              {title ? <h3 className="font-medium">{title}</h3> : null}
              {text ? <p className="mt-1 text-sm text-muted-foreground">{text}</p> : null}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Newsletter({ title, config }: { title: string; config: Record<string, unknown> }) {
  const brand = await getBrand();
  const words = text(
    config,
    "text",
    `${brand.name} flash sales, new products and special coupons for subscribers. One or two emails a week.`,
  );
  return (
    <section className="relative isolate grid gap-6 overflow-hidden rounded-lg bg-primary p-6 text-primary-foreground sm:p-10 lg:grid-cols-2 lg:items-center">
      <div data-reveal="">
        {title ? <h2 className="font-display text-2xl font-bold sm:text-3xl">{title}</h2> : null}
        {words ? <p className="mt-2 text-primary-foreground/80">{words}</p> : null}
      </div>
      <div data-reveal="" style={{ "--i": 2 } as React.CSSProperties}>
        <NewsletterForm />
      </div>
    </section>
  );
}

/** Shown only when the shop has social pages set in the admin. */
async function Social({ title, config }: { title: string; config: Record<string, unknown> }) {
  const brand = await getBrand();
  const links = (
    [
      ["Facebook", brand.social.facebook],
      ["Instagram", brand.social.instagram],
      ["YouTube", brand.social.youtube],
      ["TikTok", brand.social.tiktok],
    ] as const
  ).filter(([, url]) => url);
  if (!links.length) return null;
  const words = text(config, "text", `For new products, offers and live sale news, follow ${brand.name}`);
  return (
    <section aria-label={title || "Social pages"} className="rounded-lg border bg-card p-6 text-center sm:p-8">
      {title ? (
        <h2 data-reveal="" className="font-display text-2xl font-bold sm:text-3xl">
          {title}
        </h2>
      ) : null}
      {words ? (
        <p data-reveal="" className="mt-2 text-muted-foreground">
          {words}
        </p>
      ) : null}
      <ul className={cn("flex flex-wrap justify-center gap-3", (title || words) && "mt-6")}>
        {links.map(([label, url]) => (
          <li key={label} data-reveal="">
            <a
              href={url!}
              target="_blank"
              rel="noopener"
              className="inline-flex h-11 items-center rounded-full border border-input px-5 font-medium transition-colors hover:border-primary hover:bg-primary hover:text-primary-foreground"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function renderSection(s: HomeSection, page: number, onTop: boolean, hero?: Banner[]) {
  const body = sectionBody(s, page, onTop, hero);
  if (!body) return null;
  if (["hero", "banner", "promo", "all_products", "social"].includes(s.kind)) return body;
  const panel = !["flash_sale", "newsletter"].includes(s.kind);
  return (
    <Reveal key={s.id} className={panel ? "rounded-lg border bg-card p-3 sm:p-5" : undefined}>
      {body}
    </Reveal>
  );
}

function sectionBody(s: HomeSection, page: number, onTop: boolean, hero?: Banner[]) {
  const t = (fallback: string) => s.title ?? (s.config.no_title ? "" : fallback);
  switch (s.kind) {
    case "hero":
      return <Hero key={s.id} banners={hero} />;
    case "banner":
      return <WidePicture key={s.id} title={s.title} config={s.config} />;
    case "brands":
      return <Brands key={s.id} title={t("Brands")} />;
    case "categories":
      return <Categories key={s.id} title={t("Categories")} />;
    case "flash_sale":
      return <Flash key={s.id} title={t("Flash sale")} />;
    case "featured":
      return <Rail key={s.id} title={t("Featured products")} href="/products" kind="featured" />;
    case "best_sellers":
      return <Rail key={s.id} title={t("Best sellers")} href="/products?sort=best" kind="best" />;
    case "new_arrivals":
      return <Rail key={s.id} title={t("New arrivals")} href="/products?sort=newest" kind="newest" />;
    case "trending":
      return <Trending key={s.id} title={t("Trending now")} />;
    case "recommended":
      return <Recommended key={s.id} title={t("Recommended for you")} />;
    case "promo":
      return <Collections key={s.id} title={t("Offer collections")} />;
    case "testimonials":
      return <Testimonials key={s.id} title={t("What customers say")} />;
    case "trust":
      return <Trust key={s.id} title={s.config.no_title ? "" : s.title} config={s.config} />;
    case "newsletter":
      return <Newsletter key={s.id} title={t("Hear about offers first")} config={s.config} />;
    case "all_products":
      return <AllProducts key={s.id} title={t("All products")} page={page} onTop={onTop} />;
    case "social":
      return <Social key={s.id} title={t("Stay with us")} config={s.config} />;
    case "product_list":
      return <ProductList key={s.id} title={t("Products")} config={s.config} />;
    default:
      return null;
  }
}

function onlyOnce(sections: HomeSection[], kinds: string[]) {
  const seen = new Set<string>();
  return sections.filter((s) => {
    if (!kinds.includes(s.kind)) return true;
    if (seen.has(s.kind)) return false;
    seen.add(s.kind);
    return true;
  });
}

/**
 * The home page, with the given page of "All products". It never reads the address itself, so it is saved ready-made
 * and sent whole: before, the products came about a second after the rest. /?page=2 is a page of its own (see
 * `rewrites` in next.config.ts).
 */
export async function HomePage({
  page = 1,
  draft,
}: {
  page?: number;
  /** Shown instead of what is published: the preview in admin Content. */
  draft?: { sections: HomeSection[]; hero: Banner[] };
}) {
  const sections = draft?.sections ?? (await getHomeSections());
  // "All products" and "Follow us" are rows like any other (added by the 20261211 migration),
  // so hiding one in the admin really hides it.
  // A paginated "All products" grid only works once per page; extra copies are skipped.
  const layout = onlyOnce(sections ?? defaultLayout, ["all_products"]);
  const slides = draft?.hero ?? (await getBanners("hero"));
  const onTop = productsComeFirst(
    layout,
    slides.some((b) => b.image_path),
  );
  const brand = await getBrand();
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const sameAs = Object.values(brand.social).filter((u): u is string => !!u);
  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: brand.name,
      url: site,
      ...(brand.contact.email ? { email: brand.contact.email } : {}),
      ...(brand.contact.phone ? { telephone: brand.contact.phone } : {}),
      address: { "@type": "PostalAddress", streetAddress: brand.contact.address, addressCountry: "BD" },
      ...(sameAs.length ? { sameAs } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: brand.name,
      url: site,
      potentialAction: {
        "@type": "SearchAction",
        target: `${site}/search?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
  ];
  return (
    <div className="mx-auto max-w-[1440px] space-y-4 overflow-x-clip px-3 pt-3 pb-8 sm:space-y-6 sm:px-6 sm:pt-4">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <h1 className="sr-only">{brand.seo.defaultTitle}</h1>
      {/* Phones only: the shop's name on a line of its own above everything else (owner's request, Dec 2026). */}
      <p data-home="shop-name" className="text-center text-sm leading-tight font-semibold text-primary sm:hidden">
        {brand.tagline ? `${brand.name}: ${brand.tagline}` : brand.name}
      </p>
      {layout.map((s) => renderSection(s, page, onTop, draft?.hero))}
    </div>
  );
}
