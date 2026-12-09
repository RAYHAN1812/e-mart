import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Banknote, RotateCcw, ShieldCheck, Sparkles, Truck } from "lucide-react";
import { bnNum } from "@/lib/bn";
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
        className="animate-rise"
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
            href="/products?sale=1"
            className="group relative isolate flex min-h-40 animate-rise flex-col overflow-hidden rounded-2xl bg-sale p-5 text-white [animation-delay:120ms] sm:p-6"
          >
            <span className="flex items-center gap-2 text-sm font-medium text-white/85">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-75" />
                <span className="relative inline-flex size-2 rounded-full bg-accent" />
              </span>
              এখন চলছে
            </span>
            <span className="mt-2 font-display text-2xl leading-tight font-medium sm:text-3xl">ফ্ল্যাশ সেল</span>
            {ends ? (
              <span className="relative z-10 mt-3 hidden sm:block">
                <Countdown endsAt={ends} tone="light" />
              </span>
            ) : null}
            <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium">
              অফার দেখুন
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
            className="group relative isolate flex min-h-40 animate-rise flex-col overflow-hidden rounded-2xl bg-accent p-5 text-accent-foreground [animation-delay:220ms] sm:p-6"
          >
            <span className="flex items-center gap-2 text-sm font-medium opacity-80">
              <Sparkles className="size-4" aria-hidden="true" />
              সদ্য এসেছে
            </span>
            <span className="mt-2 font-display text-2xl leading-tight font-medium sm:text-3xl">নতুন পণ্য</span>
            <span className="mt-auto inline-flex items-center gap-1.5 pt-4 text-sm font-medium">
              নতুন কী এল দেখুন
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
  const tints = ["bg-[#EDE7F6]", "bg-[#F6EBDA]", "bg-[#E3F0EE]", "bg-[#E8ECE3]", "bg-[#F7E6E1]", "bg-[#E6EDF5]"];
  return (
    <section>
      <SectionHeading
        title={title}
        note="প্রতিদিনের প্রয়োজন থেকে উপহার, সব এক জায়গায়"
        href="/categories"
        linkLabel="সব ক্যাটাগরি"
      />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {tiles.map(({ c, image, total }, i) => (
          <li key={c.id} data-reveal="" style={{ "--i": i + 1 } as React.CSSProperties}>
            <Link
              href={`/c/${c.slug}`}
              className={`group relative flex h-full flex-col overflow-hidden rounded-2xl p-4 transition-[transform,box-shadow] duration-500 hover:-translate-y-1 hover:shadow-[0_24px_40px_-24px_rgb(0_60_38/0.5)] sm:p-5 ${tints[i % tints.length]}`}
            >
              <span className="flex items-start justify-between gap-2">
                <span>
                  <span className="block font-display text-lg leading-tight font-medium sm:text-xl">{c.name}</span>
                  <span className="mt-0.5 block text-xs text-muted-foreground sm:text-sm">{bnNum(total)}টি পণ্য</span>
                </span>
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-background/70 transition-all duration-300 group-hover:rotate-45 group-hover:bg-primary group-hover:text-primary-foreground">
                  <ArrowUpRight className="size-4" aria-hidden="true" />
                </span>
              </span>
              <span className="relative mt-3 aspect-[2/1] overflow-hidden rounded-xl sm:mt-4 sm:aspect-[4/3]">
                {image ? (
                  <Image
                    src={image}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 25vw, 50vw"
                    className="object-cover transition-transform duration-700 ease-out group-hover:scale-110"
                  />
                ) : null}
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
    <section className="relative overflow-hidden rounded-2xl border border-sale/20 bg-sale/[0.04] p-4 sm:p-6">
      <SectionHeading
        title={title}
        note="এই দামে স্টক সীমিত"
        href="/products?sale=1"
        aside={<Countdown endsAt={ends} />}
      />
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
          <li
            key={t.id}
            data-reveal=""
            className="rounded-2xl bg-surface p-6 transition-transform duration-500 hover:-translate-y-1"
          >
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
  const [zones, brand] = await Promise.all([getDeliveryZones(), getBrand()]);
  const fastest = zones.length ? zones.reduce((a, b) => (a.min_days <= b.min_days ? a : b)) : null;
  const threshold = zones.find((z) => z.free_shipping_threshold)?.free_shipping_threshold;
  const items = [
    {
      icon: Truck,
      title: "সারা দেশে ডেলিভারি",
      text: fastest
        ? `${fastest.name}: ${bnNum(fastest.min_days)}-${bnNum(fastest.max_days)} দিন${threshold ? `। ${formatBDT(threshold)}-এর বেশি কেনাকাটায় ডেলিভারি ফ্রি` : ""}`
        : "দেশের ৬৪ জেলায় ডেলিভারি",
    },
    {
      icon: Banknote,
      title: "ক্যাশ অন ডেলিভারি",
      text: "পণ্য হাতে পেয়ে টাকা দিন, অথবা বিকাশ, নগদ, রকেট বা কার্ডে অনলাইনে পেমেন্ট করুন",
    },
    { icon: RotateCcw, title: "সহজ রিটার্ন", text: "রিটার্ন নীতি অনুযায়ী যোগ্য পণ্য সহজে ফেরত দিন" },
    {
      icon: ShieldCheck,
      title: "নিরাপদ পেমেন্ট",
      text: "অর্ডার নিশ্চিত করার আগে প্রতিটি পেমেন্ট পেমেন্ট প্রতিষ্ঠান থেকে যাচাই করা হয়",
    },
  ];
  return (
    <section aria-labelledby="why-us">
      <h2 id="why-us" data-reveal="" className="mb-6 font-display text-[1.75rem] leading-tight font-bold sm:text-4xl">
        কেন {brand.name}
      </h2>
      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        {items.map(({ icon: Icon, title, text }, i) => (
          <li
            key={title}
            data-reveal=""
            style={{ "--i": i } as React.CSSProperties}
            className="group flex gap-4 rounded-2xl border bg-background p-5 transition-[border-color,box-shadow] duration-300 hover:border-primary/30 hover:shadow-[0_18px_40px_-24px_rgb(0_60_38/0.5)]"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-primary/[0.07] text-primary transition-all duration-300 group-hover:-rotate-6 group-hover:bg-primary group-hover:text-primary-foreground">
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
    <section className="relative isolate grid gap-6 overflow-hidden rounded-2xl bg-primary p-6 text-primary-foreground sm:p-12 lg:grid-cols-2 lg:items-center">
      <div data-reveal="">
        <h2 className="font-display text-3xl font-medium tracking-[-0.02em] sm:text-5xl">অফারের খবর সবার আগে পান</h2>
        <p className="mt-2 text-primary-foreground/80">
          {brand.name}-এর ফ্ল্যাশ সেল, নতুন পণ্য আর গ্রাহকদের জন্য বিশেষ কুপন। সপ্তাহে এক বা দুটি ইমেইল।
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
      ["ফেসবুক", brand.social.facebook],
      ["ইনস্টাগ্রাম", brand.social.instagram],
      ["ইউটিউব", brand.social.youtube],
      ["টিকটক", brand.social.tiktok],
    ] as const
  ).filter(([, url]) => url);
  if (!links.length) return null;
  return (
    <section aria-labelledby="social" className="rounded-2xl border p-6 text-center sm:p-10">
      <h2 id="social" data-reveal="" className="font-display text-2xl font-bold sm:text-3xl">
        আমাদের সাথে থাকুন
      </h2>
      <p data-reveal="" className="mt-2 text-muted-foreground">
        নতুন পণ্য, অফার আর লাইভ সেলের খবর পেতে {brand.name}-কে ফলো করুন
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
  if (s.kind === "hero") return body;
  return (
    <Reveal key={s.id}>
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
      return <Categories key={s.id} title={t("ক্যাটাগরি")} />;
    case "flash_sale":
      return <Flash key={s.id} title={t("ফ্ল্যাশ সেল")} />;
    case "featured":
      return <Rail key={s.id} title={t("বাছাই করা পণ্য")} href="/products" kind="featured" />;
    case "best_sellers":
      return <Rail key={s.id} title={t("বেস্ট সেলার")} href="/products?sort=best" kind="best" />;
    case "new_arrivals":
      return <Rail key={s.id} title={t("নতুন এসেছে")} href="/products?sort=newest" kind="newest" />;
    case "trending":
      return <Trending key={s.id} title={t("এখন জনপ্রিয়")} />;
    case "recommended":
      return <Recommended key={s.id} title={t("আপনার জন্য")} />;
    case "testimonials":
      return <Testimonials key={s.id} title={t("গ্রাহকদের মতামত")} />;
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
    <div className="mx-auto max-w-7xl space-y-12 overflow-x-clip px-4 pt-4 sm:space-y-20 sm:px-6 sm:pt-6">
      <h1 className="sr-only">{brand.seo.defaultTitle}</h1>
      {(sections.length ? sections : defaultLayout).map(renderSection)}
      <Reveal>
        <Social />
      </Reveal>
    </div>
  );
}
