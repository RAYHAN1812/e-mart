import Link from "next/link";
import { AttributionCapture } from "@/components/checkout/attribution-capture";
import { BrandLogo } from "@/components/brand/brand-logo";
import { Toaster } from "@/components/store/toaster";
import { TrackingScripts } from "@/components/tracking/tracking-scripts";
import { getBrand } from "@/lib/brand/get-brand";

/** Landing pages for ads: a slim header and footer so the page stays focused on one product. */
export default async function LandingLayout({ children }: { children: React.ReactNode }) {
  const brand = await getBrand();
  return (
    <div className="theme-store flex min-h-dvh flex-col bg-surface">
      <header className="border-b bg-white">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4">
          <Link href="/" aria-label={`${brand.name} home`}>
            <BrandLogo brand={brand} className="[&_img]:size-8 [&_span]:text-xl" />
          </Link>
          {brand.contact.phone ? (
            <a href={`tel:${brand.contact.phone}`} className="text-sm font-semibold text-primary">
              Call: {brand.contact.phone}
            </a>
          ) : null}
        </div>
      </header>
      <TrackingScripts />
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="border-t bg-white py-6 text-center text-xs text-muted-foreground">
        © {brand.name}.{" "}
        <Link href="/return-refund-policy" className="underline">
          Return policy
        </Link>{" "}
        |{" "}
        <Link href="/privacy-policy" className="underline">
          Privacy policy
        </Link>
      </footer>
      <Toaster />
      <AttributionCapture />
    </div>
  );
}
