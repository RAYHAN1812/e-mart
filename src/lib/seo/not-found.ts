import { pageTitles } from "@/lib/content/default-pages";

/**
 * Store pages stream inside Suspense, so a missing product would otherwise answer HTTP 200
 * with a noindex tag. The proxy uses this to answer 404 up front for catalog URLs that do not exist.
 */

/** Top-level store routes that are real folders under src/app. Kept in sync by a unit test. */
export const topLevelRoutes = new Set([
  "account",
  "admin",
  "api",
  "auth",
  "c",
  "cart",
  "categories",
  "checkout",
  "compare",
  "flash-sale",
  "lp",
  "offers",
  "order",
  "order-success",
  "product",
  "products",
  "recently-viewed",
  "search",
  "styleguide",
  "track-order",
  "wishlist",
]);

const fileRoutes = new Set([
  "sitemap.xml",
  "robots.txt",
  "icon.png",
  "apple-icon.png",
  "favicon.ico",
  "manifest.webmanifest",
]);

export type Lookup = { table: "products" | "categories" | "landing_pages"; slug: string } | "missing" | null;

/** What a path needs checked: a table row, nothing (null), or "missing" when it can't exist. */
export function lookupFor(path: string): Lookup {
  const parts = path
    .split("/")
    .filter(Boolean)
    .map((p) => {
      try {
        return decodeURIComponent(p);
      } catch {
        return p;
      }
    });
  // The lists that are saved whole. Shoppers get them at /products and /c/slug, through next.config.ts.
  if (parts[0] === "list") return "missing";
  if (parts.length === 2 && (parts[0] === "product" || parts[0] === "products"))
    return { table: "products", slug: parts[1] };
  if (parts.length === 2 && parts[0] === "c") return { table: "categories", slug: parts[1] };
  if (parts.length === 2 && parts[0] === "lp") return { table: "landing_pages", slug: parts[1] };
  if (parts.length === 1 && !topLevelRoutes.has(parts[0]) && !fileRoutes.has(parts[0]) && !pageTitles[parts[0]])
    return "missing";
  return null;
}

const cache = new Map<string, { exists: boolean; at: number }>();
const TTL = 60_000;

/** True when the row exists and is visible to the public, cached for a minute. Fails open on errors. */
export async function slugExists(table: string, slug: string): Promise<boolean> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key || slug.length > 200) return true;
  const id = `${table}:${slug}`;
  const hit = cache.get(id);
  // A page that was just published must not stay "missing" for a minute, so misses are remembered only briefly.
  if (hit && Date.now() - hit.at < (hit.exists ? TTL : 5_000)) return hit.exists;
  try {
    const res = await fetch(`${url}/rest/v1/${table}?select=id&limit=1&slug=eq.${encodeURIComponent(slug)}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return true;
    const exists = ((await res.json()) as unknown[]).length > 0;
    if (cache.size > 5000) cache.clear();
    cache.set(id, { exists, at: Date.now() });
    return exists;
  } catch {
    return true;
  }
}
