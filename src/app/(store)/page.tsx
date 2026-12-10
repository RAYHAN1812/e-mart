import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Banknote, RotateCcw, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { countOf } from "@/lib/bn";
import { Reveal } from "@/components/motion/reveal";
import { Countdown } from "@/components/store/countdown";
import { HeroSlider } from "@/components/store/hero-slider";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { ProductRail } from "@/components/store/product-grid";
import { RecommendedRail } from "@/components/store/recommended-rail";
import { SectionHeading } from "@/components/store/section-heading";
import { getBrand } from "@/lib/brand/get-brand";
import { descendantIds, getCategories, getDeliveryZones, getTrending, listProducts } from "@/lib/catalog/queries";
import { getBanners, getHomeSections, getTestimonials, type HomeSection } from "@/lib/content/queries";
import { Suspense } from "react";
import { Pagination } from "@/components/store/pagination";
import { ProductGrid } from "@/components/store/product-grid";
import { Skeleton } from "@/components/ui/skeleton";
import { sortOptions } from "@/lib/catalog/filters";
import type { ProductSort } from "@/lib/catalog/types";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";

export const metadata: Metadata = { alternates: { canonical: "/" } };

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
].map((kind, i) => ({ id: kind, kind, title: null, config: {}, position: i }) as HomeSection);

async function Hero() {
  const [banners, flash, fresh] = await Promise.all([
    getBanners("hero"),
    listProducts({ flashOnly: true, perPage: 1 }),
    listProducts({ sort: "newest", perPage: 1 }),
  ]);
  const sale = flash.items[0];
  const newest = fresh.items[0];
  const ends = sale?.flash_ends_at;
  return (
    <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <HeroSlider
        slides={banners.map((b) => ({
          id: b.id,
          title: b.title,
          subtitle: b.subtitle,
          image: mediaUrl(b.image_path, "site-media") ?? "",
          href: b.link_url,
          cta: b.cta_label,
        }))}
      />
      <div className="hidden grid-cols-2 gap-4 sm:grid lg:grid-cols-1">
        {sale ? (
          <Link
            href="/flash-sale"
            className="group relative isolate flex min-h-40 flex-col overflow-hidden rounded-lg bg-sale p-5 text-white sm:p-6"
          >
            <span className="flex items-center gap-2 text-sm font-medium text-white">
              <span className="relative flex size-2">
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              Live now
            </span>
            <span className="mt-2 font-display text-2xl leading-tight font-medium sm:text-3xl">Flash sale</span>
            {ends ? (
              <span className="relative z-10 mt-3 hidden sm:block">
                <Countdown endsAt={ends} tone="light" />
              </span>
            ) : null}
            <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium">
              Shop the sale
              <ArrowUpRight
                className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </span>
            {sale.image_path ? (
              <span className="absolute -right-6 -bottom-6 -z-10 size-32 overflow-hidden rounded-full ring-8 ring-white/10 sm:-right-8 sm:-bottom-10 sm:size-40">
                <Image src={mediaUrl(sale.image_path)!} alt="" fill sizes="176px" className="object-cover" />
              </span>
            ) : null}
          </Link>
        ) : null}
        {newest ? (
          <Link
            href="/products?sort=newest"
            className="group relative isolate flex min-h-40 flex-col overflow-hidden rounded-lg bg-accent p-5 text-accent-foreground sm:p-6"
          >
            <span className="flex items-center gap-2 text-sm font-medium opacity-80">
              <Sparkles className="size-4" aria-hidden="true" />
              Just landed
            </span>
            <span className="mt-2 font-display text-2xl leading-tight font-medium sm:text-3xl">New product</span>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium">
              See what’s new
              <ArrowUpRight
                className="size-4 transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </span>
            {newest.image_path ? (
              <span className="absolute -right-6 -bottom-6 -z-10 size-36 overflow-hidden rounded-full ring-8 ring-black/5 sm:size-44">
                <Image src={mediaUrl(newest.image_path)!} alt="" fill sizes="176px" className="object-cover" />
              </span>
            ) : null}
          </Link>
        ) : null}
      </div>
    </div>
  );
}

async function Categories({ title }: { title: string }) {
  const categories = await getCategories();
  const roots = categories.filter((c) => !c.parent_id).slice(0, 8);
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
      <SectionHeading title={title} note="Limited stock at these prices" href="/flash-sale" aside={<Countdown endsAt={ends} />} />
      <ProductRail products={items} />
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
      <ProductRail products={items} />
    </section>
  );
}

/** A section the admin adds: products from one category (or all), in a chosen order. */
async function ProductList({ title, config }: { title: string; config: Record<string, unknown> }) {
  const slug = typeof config.category_slug === "string" && config.category_slug ? config.category_slug : undefined;
  const sort = sortOptions.some((o) => o.value === config.sort) ? (config.sort as ProductSort) : "newest";
  const { items } = await listProducts({ categorySlug: slug, sort, perPage: 10 });
  if (!items.length) return null;
  const href = slug ? `/c/${slug}` : `/products?sort=${sort}`;
  return (
    <section>
      <SectionHeading title={title} href={href} />
      <ProductRail products={items} />
    </section>
  );
}

const ALL_PER_PAGE = 48;

/** Every product in the shop, always shown at the end of the homepage, page by page. */
async function AllProducts({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  const sp = await searchParams;
  const page = Math.max(1, Math.min(500, Number(sp.page) || 1));
  const { items, total } = await listProducts({ sort: "newest", page, perPage: ALL_PER_PAGE });
  if (!items.length) return null;
  return (
    <section id="all-products" className="rounded-lg border bg-card p-3 sm:p-5">
      <SectionHeading title="All products" href="/products" linkLabel="All products page" />
      <ProductGrid products={items} />
      <div className="mt-5">
        <Pagination page={page} total={total} perPage={ALL_PER_PAGE} basePath="/" params={{}} />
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
      <ProductRail products={items} />
    </section>
  );
}

async function Recommended({ title }: { title: string }) {
  const { items } = await listProducts({ sort: "rating", perPage: 10 });
  if (!items.length) return null;
  return (
    <section>
      <SectionHeading title={title} />
      <RecommendedRail fallback={items} />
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
    <section aria-label={title} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {tiles.map((t) => (
        <div key={t.href} className="flex flex-col rounded-lg border bg-card p-4">
          <h2 className="mb-3 text-lg font-bold">{t.title}</h2>
          <ul className="grid flex-1 grid-cols-2 gap-2">
            {t.r.items.slice(0, 4).map((p) => (
              <li key={p.id}>
                <Link href={`/products/${p.slug}`} className="group block">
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
                  <span className="mt-1 block truncate text-xs">{p.name}</span>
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

async function Trust() {
  const [zones, brand] = await Promise.all([getDeliveryZones(), getBrand()]);
  const fastest = zones.length ? zones.reduce((a, b) => (a.min_days <= b.min_days ? a : b)) : null;
  const threshold = zones.find((z) => z.free_shipping_threshold)?.free_shipping_threshold;
  const items = [
    {
      icon: Truck,
      title: "Delivery across Bangladesh",
      text: fastest
        ? `${fastest.name}: ${fastest.min_days} to ${fastest.max_days} days${threshold ? `. Free delivery over ${formatBDT(threshold)}` : ""}`
        : "Delivery to all 64 districts",
    },
    {
      icon: Banknote,
      title: "Cash on delivery",
      text: "Pay when your order arrives, or pay online with bKash, Nagad, Rocket or card",
    },
    { icon: RotateCcw, title: "Easy returns", text: "Return eligible items as set out in our return policy" },
    {
      icon: ShieldCheck,
      title: "Secure checkout",
      text: "Payments are verified with the provider before an order is confirmed",
    },
  ];
  return (
    <section aria-labelledby="why-us">
      <h2 id="why-us" data-reveal="" className="mb-4 font-display text-xl leading-tight font-bold sm:text-2xl">
        Why {brand.name}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {items.map(({ icon: Icon, title, text }, i) => (
          <li
            key={title}
            data-reveal=""
            style={{ "--i": i } as React.CSSProperties}
            className="flex gap-4 rounded-lg border bg-surface p-4"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-md bg-primary/10 text-primary">
              <Icon className="size-5" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-medium">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

async function Newsletter() {
  const brand = await getBrand();
  return (
    <section className="relative isolate grid gap-6 overflow-hidden rounded-lg bg-primary p-6 text-primary-foreground sm:p-10 lg:grid-cols-2 lg:items-center">
      <div data-reveal="">
        <h2 className="font-display text-2xl font-bold sm:text-3xl">Hear about offers first</h2>
        <p className="mt-2 text-primary-foreground/80">
          {brand.name} flash sales, new products and special coupons for subscribers. One or two emails a week.
        </p>
      </div>
      <div data-reveal="" style={{ "--i": 2 } as React.CSSProperties}>
        <NewsletterForm />
      </div>
    </section>
  );
}

/** Shown only when the shop has social pages set in the admin. */
async function Social() {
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
  return (
    <section aria-labelledby="social" className="rounded-lg border bg-card p-6 text-center sm:p-8">
      <h2 id="social" data-reveal="" className="font-display text-2xl font-bold sm:text-3xl">
        Stay with us
      </h2>
      <p data-reveal="" className="mt-2 text-muted-foreground">
        For new products, offers and live sale news, follow {brand.name}
      </p>
      <ul className="mt-6 flex flex-wrap justify-center gap-3">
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

function renderSection(s: HomeSection) {
  const body = sectionBody(s);
  if (!body) return null;
  if (s.kind === "hero" || s.kind === "promo") return body;
  const panel = !["flash_sale", "newsletter"].includes(s.kind);
  return (
    <Reveal key={s.id} className={panel ? "rounded-lg border bg-card p-3 sm:p-5" : undefined}>
      {body}
    </Reveal>
  );
}

function sectionBody(s: HomeSection) {
  const t = (fallback: string) => s.title ?? fallback;
  switch (s.kind) {
    case "hero":
      return <Hero key={s.id} />;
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
      return <Trust key={s.id} />;
    case "newsletter":
      return <Newsletter key={s.id} />;
    case "product_list":
      return <ProductList key={s.id} title={t("Products")} config={s.config} />;
    default:
      return null;
  }
}

export default async function HomePage({ searchParams }: PageProps<"/">) {
  const sections = await getHomeSections();
  const brand = await getBrand();
  return (
    <div className="mx-auto max-w-[1440px] space-y-4 overflow-x-clip px-3 pt-3 pb-8 sm:space-y-6 sm:px-6 sm:pt-4">
      <h1 className="sr-only">{brand.seo.defaultTitle}</h1>
      {(sections ?? defaultLayout).map(renderSection)}
      <Suspense fallback={<Skeleton className="h-96" />}>
        <AllProducts searchParams={searchParams} />
      </Suspense>
      <Social />
    </div>
  );
}
