import type { Metadata, Viewport } from "next";
import { getBrand } from "@/lib/brand/get-brand";
import { letterIcon } from "@/lib/brand/letter-icon";
import { brandCssVariables } from "@/lib/brand/theme";
import { lookSignature } from "@/lib/look-signature";
import { getTypography, typographyFontIds, typographyStyle } from "@/lib/typography/get";
import { fontClasses, fontVariables } from "./fonts";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const brand = await getBrand();
  return {
    metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
    title: { default: brand.seo.defaultTitle, template: brand.seo.titleTemplate },
    description: brand.seo.defaultDescription,
    applicationName: brand.name,
    // Set here, not as app/icon.png: a file in app/ would always win over the icon chosen in Settings.
    // Until one is chosen: the first letter of the store name in its own colour.
    icons: brand.logo.iconUrl
      ? { icon: brand.logo.iconUrl, apple: brand.logo.iconUrl }
      : { icon: { url: letterIcon(brand), type: "image/svg+xml" } },
    openGraph: {
      siteName: brand.name,
      type: "website",
      locale: "en_US",
      ...(brand.seo.ogImageUrl ? { images: [brand.seo.ogImageUrl] } : {}),
    },
    ...(brand.seo.ogImageUrl ? { twitter: { card: "summary_large_image", images: [brand.seo.ogImageUrl] } } : {}),
  };
}

export async function generateViewport(): Promise<Viewport> {
  const brand = await getBrand();
  return { themeColor: brand.colors.primary, width: "device-width", initialScale: 1 };
}

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const [brand, typography, look] = await Promise.all([getBrand(), getTypography(), lookSignature()]);
  return (
    <html
      lang="en"
      data-look={look}
      className={`${fontVariables} ${fontClasses(typographyFontIds(typography))}`.trim()}
      style={{ ...brandCssVariables(brand), ...typographyStyle(typography) } as React.CSSProperties}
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
