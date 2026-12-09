import type { MetadataRoute } from "next";
import { publicEnv } from "@/lib/env";

const base = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  // Only the live domain is indexed; staging and preview copies ask search engines to stay out.
  const live = /^https:\/\/(www\.)?sadidmartbd\.com$/.test(base);
  if (!live) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/admin",
        "/account",
        "/cart",
        "/checkout",
        "/order/",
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
