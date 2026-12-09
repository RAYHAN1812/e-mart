"use client";
import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveLandingPage, type LandingState } from "../actions";

export type LandingFormValue = {
  id?: string;
  product_id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string;
  hero_image_path: string;
  video_url: string;
  benefits: string;
  faqs: string;
  offer_text: string;
  offer_ends_at: string;
  cta_label: string;
  show_reviews: boolean;
  is_published: boolean;
};

const area = "flex w-full rounded-md border border-input bg-background px-3 py-2 text-sm";

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

export function LandingForm({
  initial,
  products,
  canWrite,
}: {
  initial: LandingFormValue;
  products: { id: string; name: string; slug: string }[];
  canWrite: boolean;
}) {
  const [state, action, pending] = useActionState<LandingState, FormData>(saveLandingPage, {});
  const [slug, setSlug] = useState(initial.slug);
  return (
    <form action={action} className="space-y-5">
      {initial.id ? <input type="hidden" name="id" value={initial.id} /> : null}
      <section className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <Label htmlFor="lp-product">পণ্য</Label>
          <select
            id="lp-product"
            name="product_id"
            defaultValue={initial.product_id}
            required
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
            onChange={(e) => {
              const p = products.find((x) => x.id === e.target.value);
              if (p && !slug) setSlug(slugify(p.slug));
            }}
          >
            <option value="">পণ্য বেছে নিন</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="lp-slug">পেজের লিংক</Label>
          <div className="flex items-center gap-1 text-sm">
            <span className="text-muted-foreground">/lp/</span>
            <Input
              id="lp-slug"
              name="slug"
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
              required
              placeholder="winter-jacket-offer"
            />
          </div>
        </div>
        <div>
          <Label htmlFor="lp-title">ব্রাউজার ও শেয়ারের শিরোনাম</Label>
          <Input id="lp-title" name="title" defaultValue={initial.title} required maxLength={120} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-headline">মূল শিরোনাম</Label>
          <Input id="lp-headline" name="headline" defaultValue={initial.headline} required maxLength={200} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-sub">উপশিরোনাম</Label>
          <textarea
            id="lp-sub"
            name="subheadline"
            defaultValue={initial.subheadline}
            maxLength={400}
            className={`${area} min-h-16`}
          />
        </div>
      </section>

      <section className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="lp-hero">প্রধান ছবি (খালি রাখলে পণ্যের প্রথম ছবি)</Label>
          <Input
            id="lp-hero"
            name="hero_image_path"
            defaultValue={initial.hero_image_path}
            placeholder="ছবির লিংক বা স্টোরেজ পাথ"
          />
        </div>
        <div>
          <Label htmlFor="lp-video">ভিডিও (YouTube বা Facebook লিংক)</Label>
          <Input
            id="lp-video"
            name="video_url"
            defaultValue={initial.video_url}
            placeholder="https://www.youtube.com/watch?v=…"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-benefits">সুবিধা (প্রতি লাইনে একটি)</Label>
          <textarea
            id="lp-benefits"
            name="benefits"
            defaultValue={initial.benefits}
            className={`${area} min-h-32`}
            placeholder={"১০০% সুতি কাপড়\nসব সাইজ পাওয়া যায়\nপণ্য হাতে পেয়ে টাকা দিন"}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-faqs">
            সাধারণ জিজ্ঞাসা (প্রথম লাইনে প্রশ্ন, পরের লাইনে উত্তর, প্রতিটির মাঝে একটি ফাঁকা লাইন)
          </Label>
          <textarea
            id="lp-faqs"
            name="faqs"
            defaultValue={initial.faqs}
            className={`${area} min-h-32`}
            placeholder={
              "ডেলিভারি কত দিনে হয়?\nঢাকায় ১-২ দিন, ঢাকার বাইরে ৩-৫ দিন।\n\nপণ্য পছন্দ না হলে?\nডেলিভারির সময় ফেরত দিতে পারবেন।"
            }
          />
        </div>
      </section>

      <section className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="lp-offer">অফারের লেখা</Label>
          <Input
            id="lp-offer"
            name="offer_text"
            defaultValue={initial.offer_text}
            maxLength={200}
            placeholder="আজই অর্ডারে ফ্রি ডেলিভারি"
          />
        </div>
        <div>
          <Label htmlFor="lp-offer-end">অফার শেষ হবে (বাংলাদেশ সময়)</Label>
          <Input id="lp-offer-end" type="datetime-local" name="offer_ends_at" defaultValue={initial.offer_ends_at} />
        </div>
        <div>
          <Label htmlFor="lp-cta">অর্ডার বাটনের লেখা</Label>
          <Input id="lp-cta" name="cta_label" defaultValue={initial.cta_label} required maxLength={40} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="show_reviews" defaultChecked={initial.show_reviews} /> পণ্যের আসল রিভিউ দেখান
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_published" defaultChecked={initial.is_published} /> প্রকাশ করুন
        </label>
      </section>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending || !canWrite}>
          {pending ? "সংরক্ষণ হচ্ছে…" : "সংরক্ষণ করুন"}
        </Button>
        {state.error ? (
          <p role="alert" className="text-sm text-destructive">
            {state.error}
          </p>
        ) : null}
        {state.ok ? <p className="text-sm text-success">{state.ok}</p> : null}
      </div>
    </form>
  );
}
