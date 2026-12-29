# SEO strategy

Canonical site: **https://sadidmartbd.com** (set `NEXT_PUBLIC_SITE_URL`). `www` redirects to the bare domain.

## Technical

- `lang` marks Bangla text; titles use the template `%s | Sadid Mart`.
- Each product, category and page has a unique Bangla title (under 60 characters) and description (under 155).
- Canonical URLs on every page; filtered and sorted listing URLs canonicalise to the unfiltered category,
  and `?page=N` keeps its own canonical.
- `sitemap.xml` lists the homepage, categories, active products and policy pages, with `lastModified`.
  Draft, archived and deleted products are excluded and return **404**. The proxy (`src/proxy.ts` with
  `src/lib/seo/not-found.ts`) checks product, category and landing page slugs before rendering, so a missing
  URL gets a real 404 status rather than a streamed 200 with `noindex`.
- `robots.txt` blocks `/admin`, `/account`, `/cart`, `/checkout`, `/api` and search-result pages. On preview
  and local copies it blocks everything. A store with `SITE_INDEXABLE=false` sends `X-Robots-Tag: noindex` on every
  page instead and lets crawlers in, because Google can only read a noindex on a page it may open.
- Security headers (`next.config.ts`): CSP, `X-Frame-Options: DENY`, `nosniff`, referrer and permissions policy;
  HSTS and `upgrade-insecure-requests` only when `NEXT_PUBLIC_SITE_URL` is https.
- Structured data: `Organization` and `WebSite` (with `SearchAction`) on the homepage, `Product` with `Offer`
  (price in BDT, availability) and `AggregateRating` only when real reviews exist, `BreadcrumbList`, `FAQPage`.
- Images: `next/image`, descriptive Bangla `alt`, AVIF/WebP, explicit sizes. Core Web Vitals target: LCP < 2.5s
  on 4G, CLS < 0.1, INP < 200ms; Lighthouse 90+ on mobile.

## Content

- Category pages carry a short Bangla introduction (2–3 sentences) above the grid and an FAQ below where useful.
- Product names follow "brand + product + key spec" in Bangla, with the English model name where shoppers search it.
- Never publish fake reviews or ratings. Rating markup appears only when real reviews exist.

## Search Console and Merchant Center

1. The owner verifies sadidmartbd.com in Google Search Console with a DNS TXT record at Porkbun (owner approves the DNS change).
2. Submit `https://sadidmartbd.com/sitemap.xml`.
3. Merchant Center: free listings from a product feed at `/feeds/google.xml` (planned), using the same prices
   and stock as the site. No paid Shopping campaigns without approval.
