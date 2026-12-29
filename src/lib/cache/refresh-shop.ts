import "server-only";
import { updateTag } from "next/cache";
import { after } from "next/server";
import { publicEnv } from "@/lib/env";
import { createSupabasePublicClient } from "@/lib/supabase/public";

const MAX_PAGES = 120;
const AT_ONCE = 5;

/** The newest save this server knows of. Several saves in a row open the pages once, after the last one. */
let newest = 0;

/**
 * Clears saved data after staff change something the whole shop shows, then opens the shop's pages itself. `updateTag`
 * makes the next visitor of every page wait 2 to 3 seconds for a fresh copy; this way that visitor is the server.
 */
export function refreshShop(tag: string) {
  updateTag(tag);
  warm(shopPaths);
}

/** Opens one landing page after it was published, so the first visitor from an ad doesn't wait. */
export function warmLandingPage(slug: string) {
  warm(async () => [`/lp/${slug}`]);
}

function warm(paths: () => Promise<string[]>) {
  // Only the live shop has saved pages worth opening; previews and local copies don't.
  if (process.env.VERCEL_ENV !== "production") return;
  const mine = ++newest;
  after(async () => {
    await new Promise((r) => setTimeout(r, 1500));
    if (mine === newest) await openPages(await paths());
  });
}

/** Never fails: a page that couldn't be opened is simply made for its first visitor, as before. */
export async function openPages(paths: string[]) {
  const site = publicEnv.NEXT_PUBLIC_SITE_URL.replace(/\/$/, "");
  const waiting = paths.slice(0, MAX_PAGES);
  await Promise.all(
    Array.from({ length: AT_ONCE }, async () => {
      for (let path = waiting.shift(); path; path = waiting.shift())
        await fetch(site + path, { cache: "no-store", signal: AbortSignal.timeout(15_000) })
          .then((r) => r.arrayBuffer())
          .catch(() => null);
    }),
  );
}

/** The pages shoppers open most first: main pages, landing pages, categories, then the newest products. */
export async function shopPaths(): Promise<string[]> {
  const main = ["/", "/products", "/categories", "/cart", "/checkout"];
  const db = createSupabasePublicClient();
  if (!db) return main;
  const slugs = async (rows: PromiseLike<{ data: { slug: string }[] | null }>, base: string) =>
    ((await rows).data ?? []).map((r) => base + r.slug);
  const [landing, categories, products] = await Promise.all([
    slugs(db.from("landing_pages").select("slug").eq("is_published", true).limit(20), "/lp/"),
    slugs(db.from("categories").select("slug").eq("is_active", true).limit(40), "/c/"),
    slugs(
      db
        .from("products")
        .select("slug")
        .eq("status", "active")
        .order("created_at", { ascending: false })
        .limit(MAX_PAGES),
      "/product/",
    ),
  ]);
  return [...main, ...landing, ...categories, ...products];
}
