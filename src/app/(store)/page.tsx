import Image from "next/image";
import Link from "next/link";
import { Banknote, RotateCcw, ShieldCheck, Truck } from "lucide-react";
import { Countdown } from "@/components/store/countdown";
import { HeroSlider } from "@/components/store/hero-slider";
import { NewsletterForm } from "@/components/store/newsletter-form";
import { ProductRail } from "@/components/store/product-grid";
import { RecommendedRail } from "@/components/store/recommended-rail";
import { SectionHeading } from "@/components/store/section-heading";
import { getBrand } from "@/lib/brand/get-brand";
import { descendantIds, getCategories, getDeliveryZones, getTrending, listProducts } from "@/lib/catalog/queries";
import { getBanners, getHomeSections, getTestimonials, type HomeSection } from "@/lib/content/queries";
import { mediaUrl } from "@/lib/media";
import { formatBDT } from "@/lib/money";

const defaultLayout: HomeSection[] = [
  "hero",
  "categories",
  "flash_sale",
  "featured",
  "best_sellers",
  "new_arrivals",
  "trending",
  "recommended",
  "testimonials",
  "trust",
  "newsletter",
].map((kind, i) => ({ id: kind, kind, title: null, config: {}, position: i }) as HomeSection);

async function Hero() {
  const banners = await getBanners("hero");
  return (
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
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {tiles.map(({ c, image, total }) => (
          <li key={c.id}>
            <Link
              href={`/c/${c.slug}`}
              className="group flex items-center gap-3 rounded-lg bg-surface p-3 transition-colors hover:bg-muted sm:flex-col sm:items-start sm:p-4"
            >
              <span className="relative aspect-square w-14 shrink-0 overflow-hidden rounded-md bg-background sm:w-full">
                {image ? (
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 25vw, 56px"
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                  />
                ) : null}
              </span>
              <span>
                <span className="block text-sm leading-tight font-medium sm:text-base">{c.name}</span>
                <span className="text-xs text-muted-foreground">{total} products</span>
              </span>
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
    <section className="rounded-xl border border-sale/25 bg-sale/[0.04] p-4 sm:p-6">
      <SectionHeading title={title} href="/products?sale=1" aside={<Countdown endsAt={ends} />} />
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

async function Testimonials({ title }: { title: string }) {
  const items = await getTestimonials();
  if (!items.length) return null;
  return (
    <section>
      <SectionHeading title={title} />
      <ul className="grid gap-4 sm:grid-cols-3">
        {items.map((t) => (
          <li key={t.id} className="rounded-lg bg-surface p-5">
            <blockquote className="font-display text-lg leading-snug">“{t.body}”</blockquote>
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
  const zones = await getDeliveryZones();
  const fastest = zones.length ? zones.reduce((a, b) => (a.min_days <= b.min_days ? a : b)) : null;
  const threshold = zones.find((z) => z.free_shipping_threshold)?.free_shipping_threshold;
  const items = [
    {
      icon: Truck,
      title: "Delivery across Bangladesh",
      text: fastest
        ? `${fastest.name}: ${fastest.min_days} to ${fastest.max_days} days${threshold ? `. Free over ${formatBDT(threshold)}` : ""}`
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
    <section aria-label="Our service">
      <ul className="grid gap-px overflow-hidden rounded-xl border bg-border sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3 bg-background p-5">
            <Icon className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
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
    <section className="grid gap-6 rounded-xl bg-primary p-6 text-primary-foreground sm:p-10 lg:grid-cols-2 lg:items-center">
      <div>
        <h2 className="font-display text-3xl font-medium">Hear about offers first</h2>
        <p className="mt-2 text-primary-foreground/80">
          Flash sales, new arrivals and member-only coupons from {brand.name}. One or two emails a week.
        </p>
      </div>
      <NewsletterForm />
    </section>
  );
}

function renderSection(s: HomeSection) {
  const t = (fallback: string) => s.title ?? fallback;
  switch (s.kind) {
    case "hero":
      return <Hero key={s.id} />;
    case "categories":
      return <Categories key={s.id} title={t("Shop by category")} />;
    case "flash_sale":
      return <Flash key={s.id} title={t("Flash sale")} />;
    case "featured":
      return <Rail key={s.id} title={t("Featured")} href="/products" kind="featured" />;
    case "best_sellers":
      return <Rail key={s.id} title={t("Best sellers")} href="/products?sort=best" kind="best" />;
    case "new_arrivals":
      return <Rail key={s.id} title={t("New arrivals")} href="/products?sort=newest" kind="newest" />;
    case "trending":
      return <Trending key={s.id} title={t("Trending now")} />;
    case "recommended":
      return <Recommended key={s.id} title={t("Recommended for you")} />;
    case "testimonials":
      return <Testimonials key={s.id} title={t("What customers say")} />;
    case "trust":
      return <Trust key={s.id} />;
    case "newsletter":
      return <Newsletter key={s.id} />;
    default:
      return null;
  }
}

export default async function HomePage() {
  const sections = await getHomeSections();
  const brand = await getBrand();
  return (
    <div className="mx-auto max-w-7xl space-y-14 px-4 pt-4 sm:space-y-20 sm:px-6 sm:pt-6">
      <h1 className="sr-only">{brand.seo.defaultTitle}</h1>
      {(sections.length ? sections : defaultLayout).map(renderSection)}
    </div>
  );
}
