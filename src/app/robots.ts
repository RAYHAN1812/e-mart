import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";
import { isClosed, isIndexable } from "@/lib/seo/indexable";

const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  // A closed store sends noindex with every page (next.config.ts). Google can only read that on pages it may open.
  if (isClosed()) return { rules: { userAgent: "*", allow: "/" } };
  // Only a live https address is indexed; preview and local copies ask search engines to stay out.
  if (!isIndexable(base)) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/account",
        "/cart",
        "/checkout",
        "/order",
        "/api/",
        "/auth/",
        "/lp/",
        "/search",
        "/compare",
        "/wishlist",
        "/recently-viewed",
        "/styleguide",
      ],
    },
    sitemap: `${base}/sitemap.xml`,
    host: base,
  };
}
