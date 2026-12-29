import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";
import { listingParams } from "./src/lib/catalog/listing-params";
import { isClosed } from "./src/lib/seo/indexable";

/** This computer's network (Wi-Fi/LAN) IPv4 addresses, so a phone on the same network can open the dev server. */
const lanAddresses = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === "IPv4" && !a.internal)
  .map((a) => a!.address);

const supabase = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const dev = process.env.NODE_ENV !== "production";
const https = (process.env.NEXT_PUBLIC_SITE_URL ?? "").startsWith("https://");

/**
 * Content Security Policy. Next.js inlines small scripts in static shells, so scripts allow
 * 'unsafe-inline' (nonces would turn off static rendering); sources are still limited to this
 * site plus the analytics and payment hosts the store is set up for. The Google hosts are the ones its guide asks for:
 * Analytics 4 and Tag Manager's preview (developers.google.com/tag-platform/security/guides/csp). Google Ads needs more.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} https://www.googletagmanager.com https://tagmanager.google.com https://connect.facebook.net`,
  "style-src 'self' 'unsafe-inline' https://www.googletagmanager.com https://tagmanager.google.com https://fonts.googleapis.com",
  `img-src 'self' data: blob: ${supabase} https://www.facebook.com https://*.google-analytics.com https://*.googletagmanager.com https://ssl.gstatic.com https://www.gstatic.com https://i.ytimg.com`,
  "font-src 'self' data: https://fonts.gstatic.com",
  `connect-src 'self' ${supabase} ${supabase.replace(/^http/, "ws")} https://*.google-analytics.com https://*.google.com https://*.googletagmanager.com https://www.facebook.com`,
  "frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com https://www.facebook.com",
  "form-action 'self' https://*.sslcommerz.com https://*.bka.sh https://*.mynagad.com",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "object-src 'none'",
  ...(https ? ["upgrade-insecure-requests"] : []),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(self)" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  // Development only: lets a phone on the same Wi-Fi load the dev server's scripts and fonts.
  allowedDevOrigins: lanAddresses,
  cacheComponents: true,
  /**
   * Built-in "minutes" and "hours" profiles expire after 1 hour and 1 day. A product page nobody opened in that time
   * had to be rebuilt while the shopper waited (1-2 s on the live site). These profiles keep the same freshness
   * (a page is refreshed in the background after revalidate) but never expire in practice, so a stale copy is served
   * at once. Admin edits still clear the cache straight away through cache tags.
   */
  cacheLife: {
    catalog: { stale: 300, revalidate: 120, expire: 60 * 60 * 24 * 30 },
    catalogSlow: { stale: 300, revalidate: 3600, expire: 60 * 60 * 24 * 30 },
  },
  partialPrefetching: true,
  experimental: {
    authInterrupts: true,
    // Picture uploads (up to 4 MB) go through server actions; the default is 1 MB and the hosting stops at 4.5 MB.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  poweredByHeader: false,
  images: {
    formats: ["image/avif", "image/webp"],
    minimumCacheTTL: 60 * 60 * 24 * 30,
    // Uploaded photos are served from Supabase Storage (or the local stand-in on this computer).
    remotePatterns: supabase ? [new URL(`${supabase.replace(/\/$/, "")}/storage/v1/object/public/**`)] : [],
    // Only the local stack lives on this computer's own address; production storage is never a local IP.
    dangerouslyAllowLocalIP: /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(supabase),
  },
  /** Product pages live at /product/slug; the old /products/slug links keep working with a permanent redirect. */
  async redirects() {
    return [{ source: "/products/:slug", destination: "/product/:slug", permanent: true }];
  },
  /**
   * Later pages of the home page's product list are pages of their own, so the home page needs no server at all.
   * Never link to /?page=2 with next/link: see Pagination.
   * All products and the categories are saved whole too, for an address without a filter, an order or a page number.
   */
  async rewrites() {
    const page = { type: "query" as const, key: "page", value: "(?<page>[2-9]|[1-9]\\d{1,2})" };
    const missing = listingParams.map((key) => ({ type: "query" as const, key }));
    return {
      beforeFiles: [
        { source: "/", has: [page], destination: "/home/:page" },
        { source: "/products", missing, destination: "/list/products" },
        { source: "/c/:slug", missing, destination: "/list/c/:slug" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // A store with SITE_INDEXABLE=false stays out of search results. robots.ts lets Google in to read this.
      ...(isClosed() ? [{ source: "/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex" }] }] : []),
      // Keep the staff dashboard out of search engines.
      { source: "/admin/:path*", headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // The preview window of the home page editor. No other site may show it either.
      {
        source: "/admin/home-preview",
        headers: [
          { key: "Content-Security-Policy", value: csp.replace("frame-ancestors 'none'", "frame-ancestors 'self'") },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
      // Google Tag Assistant opens the shop with this in the address and has to stay in touch with that window. The usual
      // rule cuts windows of other sites off, so the check could never connect.
      {
        source: "/:path((?!admin|account).*)",
        has: [{ type: "query", key: "gtm_debug" }],
        headers: [{ key: "Cross-Origin-Opener-Policy", value: "unsafe-none" }],
      },
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
