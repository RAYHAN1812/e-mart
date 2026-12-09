import Link from "next/link";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Button } from "@/components/ui/button";
import { getBrand } from "@/lib/brand/get-brand";

export default async function HomePage() {
  const brand = await getBrand();
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center gap-8 px-6 py-24">
      <BrandLogo brand={brand} />
      <h1 className="font-display text-4xl leading-tight font-medium text-balance sm:text-5xl">{brand.tagline}</h1>
      <p className="max-w-prose text-lg text-muted-foreground">
        The storefront is being built. This preview shows the design systems for the shop and the admin dashboard.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link href="/styleguide">View shop design system</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/styleguide/admin">View admin design system</Link>
        </Button>
      </div>
    </main>
  );
}
