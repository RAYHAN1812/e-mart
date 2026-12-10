import { CheckCircle2, ShieldCheck, Truck, Undo2 } from "lucide-react";
import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { LandingOrder } from "@/components/landing/landing-order";
import { Countdown } from "@/components/store/countdown";
import { Rating } from "@/components/store/rating";
import { bnDate } from "@/lib/bn";
import { getProductBySlug, getReviews } from "@/lib/catalog/queries";
import { enabledPaymentMethods, deliveryFees } from "@/lib/checkout/server";
import { embedUrl, getLandingPage } from "@/lib/landing/queries";
import { mediaUrl } from "@/lib/media";

export async function generateMetadata({ params }: PageProps<"/lp/[slug]">): Promise<Metadata> {
  const lp = await getLandingPage((await params).slug);
  if (!lp) return { title: "Not found", robots: { index: false } };
  return {
    title: lp.title,
    description: lp.subheadline ?? lp.headline,
    // Ad landing pages duplicate the product page, so keep them out of search results.
    robots: { index: false, follow: true },
    openGraph: {
      title: lp.headline,
      description: lp.subheadline ?? undefined,
      images: lp.hero_image_path ? [mediaUrl(lp.hero_image_path)!] : undefined,
    },
  };
}

const isFuture = (iso: string | null) => !!iso && Date.parse(iso) > Date.now();

export default function LandingPageRoute({ params }: PageProps<"/lp/[slug]">) {
  return (
    <Suspense fallback={<div className="mx-auto h-[80vh] max-w-5xl animate-pulse bg-secondary" />}>
      <Landing params={params} />
    </Suspense>
  );
}

async function Landing({ params }: Pick<PageProps<"/lp/[slug]">, "params">) {
  const { slug } = await params;
  const lp = await getLandingPage(slug);
  if (!lp?.product || lp.product.status !== "active") notFound();
  const product = await getProductBySlug(lp.product.slug);
  if (!product) notFound();
  const [methods, fees, reviews] = await Promise.all([
    enabledPaymentMethods(),
    deliveryFees(),
    lp.show_reviews ? getReviews(product.id) : Promise.resolve([]),
  ]);
  const hero = mediaUrl(lp.hero_image_path) ?? mediaUrl(product.images[0]?.storage_path);
  const video = embedUrl(lp.video_url);
  const flash = new Map(product.flash.map((f) => [f.variant_id, f.sale_price]));
  const variants = product.variants.map((v) => ({
    id: v.id,
    title: v.title === "Default" ? product.name : v.title,
    price: v.price,
    compare_at_price: v.compare_at_price,
    available: v.available,
    sale_price: flash.get(v.id),
  }));
  const offerLive = isFuture(lp.offer_ends_at);

  return (
    <article className="mx-auto max-w-5xl space-y-8 px-4 py-6 sm:py-10">
      <section className="grid items-center gap-6 md:grid-cols-2">
        <div className="space-y-4">
          <h1 className="font-display text-3xl leading-tight font-bold text-primary sm:text-4xl">{lp.headline}</h1>
          {lp.subheadline ? <p className="text-lg text-muted-foreground">{lp.subheadline}</p> : null}
          {product.rating_count > 0 ? (
            <div className="flex items-center gap-2 text-sm">
              <Rating value={product.rating_avg} count={product.rating_count} className="text-sm" />
              <span>Reviews</span>
            </div>
          ) : null}
          {lp.offer_text ? (
            <div className="space-y-2 rounded-lg bg-accent/15 p-3">
              <p className="font-semibold text-sale">{lp.offer_text}</p>
              {offerLive ? <Countdown endsAt={lp.offer_ends_at!} tone="sale" /> : null}
            </div>
          ) : null}
          <a
            href="#order"
            className="inline-flex h-12 items-center rounded-md bg-accent px-8 text-base font-bold text-accent-foreground hover:bg-accent/90"
          >
            {lp.cta_label}
          </a>
        </div>
        {hero ? (
          <div className="relative aspect-square overflow-hidden rounded-xl border bg-white">
            <Image
              src={hero}
              alt={product.name}
              fill
              priority
              sizes="(min-width: 768px) 480px, 100vw"
              className="object-contain"
            />
          </div>
        ) : null}
      </section>

      <ul className="grid grid-cols-3 gap-2 text-center text-xs sm:text-sm">
        {[
          [Truck, "Home delivery across the country"],
          [ShieldCheck, "Check before you pay"],
          [Undo2, "Easy returns"],
        ].map(([Icon, text]) => {
          const I = Icon as typeof Truck;
          return (
            <li key={text as string} className="rounded-lg border bg-card p-3">
              <I className="mx-auto mb-1 size-5 text-primary" aria-hidden />
              {text as string}
            </li>
          );
        })}
      </ul>

      {lp.benefits.length ? (
        <section className="rounded-xl border bg-card p-5 sm:p-6">
          <h2 className="mb-4 font-display text-2xl font-bold">Why buy this product</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {lp.benefits.map((b, i) => (
              <li key={i} className="flex gap-2">
                <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-success" aria-hidden />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {video ? (
        <section className="overflow-hidden rounded-xl border bg-black">
          <iframe
            src={video}
            title={`${product.name} video`}
            className="aspect-video w-full"
            loading="lazy"
            allow="encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </section>
      ) : null}

      {product.images.length > 1 ? (
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {product.images.slice(0, 8).map((img) => (
            <div key={img.storage_path} className="relative aspect-square overflow-hidden rounded-lg border bg-white">
              <Image
                src={mediaUrl(img.storage_path)!}
                alt={img.alt || product.name}
                fill
                sizes="240px"
                className="object-contain"
                loading="lazy"
              />
            </div>
          ))}
        </section>
      ) : null}

      {product.short_description ? (
        <section className="rounded-xl border bg-card p-5 whitespace-pre-line sm:p-6">
          {product.short_description}
        </section>
      ) : null}

      {reviews.length ? (
        <section className="space-y-3">
          <h2 className="font-display text-2xl font-bold">What customers say</h2>
          <ul className="grid gap-3 sm:grid-cols-2">
            {reviews.slice(0, 6).map((r) => (
              <li key={r.id} className="rounded-lg border bg-card p-4 text-sm">
                <div className="flex items-center justify-between">
                  <Rating value={r.rating} count={1} className="[&>.tabular]:hidden" />
                  <span className="text-xs text-muted-foreground">{bnDate(r.created_at)}</span>
                </div>
                {r.body ? <p className="mt-2 whitespace-pre-line">{r.body}</p> : null}
                <p className="mt-2 text-xs text-muted-foreground">
                  {r.author}
                  {r.is_verified ? ", verified buyer" : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section id="order" className="scroll-mt-4 rounded-xl border-2 border-primary bg-white p-4 sm:p-6">
        <h2 className="mb-1 text-center font-display text-2xl font-bold">Fill in the form below to order</h2>
        <p className="mb-5 text-center text-sm text-muted-foreground">We’ll call you to confirm the order.</p>
        <LandingOrder variants={variants} methods={methods} fees={fees} slug={lp.slug} ctaLabel={lp.cta_label} />
      </section>

      {lp.faqs.length ? (
        <section className="space-y-2">
          <h2 className="font-display text-2xl font-bold">Frequently asked questions</h2>
          {lp.faqs.map((f, i) => (
            <details key={i} className="rounded-lg border bg-card p-4">
              <summary className="cursor-pointer font-medium">{f.q}</summary>
              <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">{f.a}</p>
            </details>
          ))}
        </section>
      ) : null}
    </article>
  );
}
