import type { Metadata, Viewport } from "next";
import { getBrand } from "@/lib/brand/get-brand";
import { brandCssVariables } from "@/lib/brand/theme";
import { fontVariables } from "./fonts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrand();
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: brand.seo.defaultTitle, template: brand.seo.titleTemplate },
    description: brand.seo.defaultDescription,
    applicationName: brand.name,
    openGraph: { siteName: brand.name, type: "website", locale: "en_BD" },
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await getBrand();
  return { themeColor: brand.colors.primary, width: "device-width", initialScale: 1 };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const brand = await getBrand();
  return (
    <html
      lang="bn"
      className={fontVariables}
      style={brandCssVariables(brand) as React.CSSProperties}
      suppressHydrationWarning
    >
      <head>
        {/* Lets scroll animations hide content only when JavaScript is there to reveal it. */}
        <script dangerouslySetInnerHTML={{ __html: "document.documentElement.classList.add('js')" }} />
      </head>
      <body className="min-h-dvh">{children}</body>
    </html>
  );
}
