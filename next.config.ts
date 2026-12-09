import { networkInterfaces } from "node:os";
import type { NextConfig } from "next";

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
 * site plus the analytics and payment hosts the store is set up for.
 */
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""} https://www.googletagmanager.com https://connect.facebook.net`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${supabase} https://www.facebook.com https://www.google-analytics.com https://*.googletagmanager.com https://i.ytimg.com`,
  "font-src 'self' data:",
  `connect-src 'self' ${supabase} ${supabase.replace(/^http/, "ws")} https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com https://www.facebook.com`,
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://www.facebook.com",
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
  ...(https ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  // Development only: lets a phone on the same Wi-Fi load the dev server's scripts and fonts.
  allowedDevOrigins: lanAddresses,
  cacheComponents: true,
  partialPrefetching: true,
  experimental: { authInterrupts: true },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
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
