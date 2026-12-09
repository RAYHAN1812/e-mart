import type { Metadata } from "next";
import { Search, ShoppingBag, Truck } from "lucide-react";
import { BrandLogo } from "@/components/brand/brand-logo";
import { ProductCard, type ProductCardData } from "@/components/store/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getBrand } from "@/lib/brand/get-brand";
import { toPaisa } from "@/lib/money";

export const metadata: Metadata = { title: "Shop design system", robots: { index: false } };

const samples: ProductCardData[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",

    slug: "sample-headphones",
    name: "Sample over-ear wireless headphones",
    brand: "Sample brand",
    imageUrl: "/samples/headphones.jpg",
    imageAlt: "Sample headphones",
    price: toPaisa(3450),
    compareAt: toPaisa(4200),
    rating: { value: 4.5, count: 12 },
    stock: 3,
    badge: "flash",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",

    slug: "sample-watch",
    name: "Sample analogue watch with leather strap",
    brand: "Sample brand",
    imageUrl: "/samples/watch.jpg",
    imageAlt: "Sample watch",
    price: toPaisa(2190),
    rating: { value: 4, count: 4 },
    stock: 20,
    badge: "new",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",

    slug: "sample-kettle",
    name: "Sample 1.7 L electric kettle",
    brand: null,
    imageUrl: "/samples/kettle.jpg",
    imageAlt: "Sample kettle",
    price: toPaisa(1650),
    compareAt: toPaisa(1990),
    stock: 0,
  },
  {
    id: "00000000-0000-4000-8000-000000000004",

    slug: "sample-tote",
    name: "Sample jute tote bag",
    brand: "Sample brand",
    imageUrl: "/samples/tote.jpg",
    imageAlt: "Sample tote bag",
    price: toPaisa(590),
    stock: 40,
  },
];

const swatches = [
  ["Primary", "bg-primary", "Buttons, header, links"],
  ["Accent", "bg-accent", "Ratings, highlights"],
  ["Surface", "bg-surface", "Image wells, panels"],
  ["Sale", "bg-sale", "Flash sales, discounts"],
  ["Ink", "bg-foreground", "Text"],
] as const;

export default async function StoreStyleguide() {
  const brand = await getBrand();
  return (
    <>
      <div className="bg-primary pb-4 text-primary-foreground awning-edge">
        <p className="mx-auto flex max-w-7xl items-center justify-center gap-2 px-4 py-2 text-center text-sm">
          <Truck className="size-4" aria-hidden="true" /> Free delivery inside Dhaka on orders over ৳1,500
        </p>
      </div>
      <header className="mx-auto flex w-full max-w-7xl items-center gap-6 px-4 py-5 sm:px-6">
        <BrandLogo brand={brand} />
        <form className="relative hidden flex-1 md:block" role="search">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            type="search"
            placeholder="Search products, brands and categories"
            className="h-11 rounded-full bg-surface pl-10"
            aria-label="Search"
          />
        </form>
        <Button variant="ghost" size="icon" aria-label="Cart" className="ml-auto md:ml-0">
          <ShoppingBag />
        </Button>
      </header>

      <div className="mx-auto w-full max-w-7xl space-y-20 px-4 pt-8 pb-24 sm:px-6">
        <section className="grid gap-10 lg:grid-cols-[1.1fr_1fr] lg:items-end">
          <div>
            <h1
              className="font-display text-5xl leading-[1.05] font-medium tracking-[-0.02em] text-balance sm:text-6xl"
              style={{ fontVariationSettings: '"SOFT" 50, "opsz" 144' }}
            >
              Shop design system
            </h1>
            <p className="mt-5 max-w-xl text-lg text-muted-foreground">
              Fraunces sets headlines and prices of note. Inter carries every label, button and paragraph. Anek Bangla
              takes over for Bangla text: আজই অর্ডার করুন।
            </p>
          </div>
          <dl className="grid grid-cols-5 gap-3">
            {swatches.map(([name, cls, use]) => (
              <div key={name}>
                <div className={`${cls} aspect-square rounded-lg border`} />
                <dt className="mt-2 text-sm font-medium">{name}</dt>
                <dd className="text-xs text-muted-foreground">{use}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section aria-labelledby="type">
          <h2 id="type" className="font-display text-3xl font-medium">
            Type scale
          </h2>
          <div className="mt-6 divide-y border-y">
            {[
              ["Display 60", "font-display text-6xl font-medium tracking-[-0.02em]", "Eid collection"],
              ["Heading 36", "font-display text-4xl font-medium", "New arrivals this week"],
              ["Heading 24", "font-display text-2xl font-medium", "Frequently bought together"],
              ["Body 16", "text-base", "Delivered in 1 to 2 days inside Dhaka and 3 to 5 days elsewhere."],
              ["Small 14", "text-sm text-muted-foreground", "Cash on delivery available. 7-day easy return."],
            ].map(([label, cls, text]) => (
              <div key={label} className="grid items-baseline gap-2 py-4 sm:grid-cols-[140px_1fr]">
                <span className="text-xs text-muted-foreground">{label}</span>
                <span className={cls}>{text}</span>
              </div>
            ))}
          </div>
        </section>

        <section aria-labelledby="products">
          <div className="flex items-end justify-between gap-4">
            <h2 id="products" className="font-display text-3xl font-medium">
              Product cards
            </h2>
            <p className="text-sm text-muted-foreground">Sample items for layout only</p>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4">
            {samples.map((p) => (
              <ProductCard key={p.slug} product={p} />
            ))}
          </div>
        </section>

        <section aria-labelledby="controls" className="grid gap-12 lg:grid-cols-2">
          <div>
            <h2 id="controls" className="font-display text-3xl font-medium">
              Buttons and badges
            </h2>
            <div className="mt-6 flex flex-wrap gap-3">
              <Button size="lg">Add to cart</Button>
              <Button size="lg" variant="accent">
                Buy now
              </Button>
              <Button size="lg" variant="outline">
                Add to wishlist
              </Button>
              <Button size="lg" variant="ghost">
                Compare
              </Button>
              <Button size="lg" disabled>
                Out of stock
              </Button>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Badge tone="sale">Flash sale</Badge>
              <Badge tone="accent">New</Badge>
              <Badge tone="success">In stock</Badge>
              <Badge tone="warning">Only 3 left</Badge>
              <Badge>Free delivery</Badge>
            </div>
          </div>
          <form className="grid gap-4">
            <h2 className="font-display text-3xl font-medium">Checkout fields</h2>
            <div className="grid gap-1.5">
              <Label htmlFor="sg-name">Full name</Label>
              <Input id="sg-name" autoComplete="name" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="sg-phone">Mobile number</Label>
              <Input id="sg-phone" type="tel" inputMode="tel" placeholder="01XXXXXXXXX" autoComplete="tel" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="sg-bad">Delivery area</Label>
              <Input id="sg-bad" aria-invalid="true" aria-describedby="sg-bad-error" defaultValue="" />
              <p id="sg-bad-error" className="text-sm text-destructive">
                Choose your district and area so we can calculate delivery.
              </p>
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
