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
          <Label htmlFor="lp-product">Product</Label>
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
            <option value="">Choose a product</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <Label htmlFor="lp-slug">Page link</Label>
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
          <Label htmlFor="lp-title">Browser and share title</Label>
          <Input id="lp-title" name="title" defaultValue={initial.title} required maxLength={120} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-headline">Headline</Label>
          <Input id="lp-headline" name="headline" defaultValue={initial.headline} required maxLength={200} />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-sub">Subtitle</Label>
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
          <Label htmlFor="lp-hero">Main image (blank uses the product’s first image)</Label>
          <Input
            id="lp-hero"
            name="hero_image_path"
            defaultValue={initial.hero_image_path}
            placeholder="Image link or storage path"
          />
        </div>
        <div>
          <Label htmlFor="lp-video">Video (YouTube or Facebook link)</Label>
          <Input
            id="lp-video"
            name="video_url"
            defaultValue={initial.video_url}
            placeholder="https://www.youtube.com/watch?v=…"
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-benefits">Benefits (one per line)</Label>
          <textarea
            id="lp-benefits"
            name="benefits"
            defaultValue={initial.benefits}
            className={`${area} min-h-32`}
            placeholder={"100% cotton fabric\nAll sizes available\nPay when you receive it"}
          />
        </div>
        <div className="sm:col-span-2">
          <Label htmlFor="lp-faqs">
            FAQ (question on the first line, answer on the next, a blank line between each)
          </Label>
          <textarea
            id="lp-faqs"
            name="faqs"
            defaultValue={initial.faqs}
            className={`${area} min-h-32`}
            placeholder={
              "How long does delivery take?\n1-2 days in Dhaka, 3-5 days outside Dhaka.\n\nWhat if I don't like the product?\nYou can return it at delivery."
            }
          />
        </div>
      </section>

      <section className="grid gap-4 rounded-lg border bg-card p-4 sm:grid-cols-3">
        <div>
          <Label htmlFor="lp-offer">Offer text</Label>
          <Input
            id="lp-offer"
            name="offer_text"
            defaultValue={initial.offer_text}
            maxLength={200}
            placeholder="Free delivery if you order today"
          />
        </div>
        <div>
          <Label htmlFor="lp-offer-end">Offer ends (Bangladesh time)</Label>
          <Input id="lp-offer-end" type="datetime-local" name="offer_ends_at" defaultValue={initial.offer_ends_at} />
        </div>
        <div>
          <Label htmlFor="lp-cta">Order button text</Label>
          <Input id="lp-cta" name="cta_label" defaultValue={initial.cta_label} required maxLength={40} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="show_reviews" defaultChecked={initial.show_reviews} /> Show the product’s real
          reviews
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_published" defaultChecked={initial.is_published} /> Publish
        </label>
      </section>

      <div className="flex items-center gap-3">
        <Button type="submit" disabled={pending || !canWrite}>
          {pending ? "Saving…" : "Save"}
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
