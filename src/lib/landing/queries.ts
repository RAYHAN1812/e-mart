import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabasePublicClient } from "@/lib/supabase/public";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getProductCardsByIds, getRelatedProducts, listProducts } from "@/lib/catalog/queries";
import type { ProductCardRow, ProductFilters } from "@/lib/catalog/types";
import { normalizeLandingConfig, type LandingConfig, type LayoutSection } from "./config";
import { fillStandardTexts } from "./layout";

export type LandingPage = {
  id: string;
  slug: string;
  title: string;
  headline: string;
  subheadline: string | null;
  hero_image_path: string | null;
  video_url: string | null;
  benefits: string[];
  faqs: { q: string; a: string; enabled?: boolean }[];
  offer_text: string | null;
  offer_ends_at: string | null;
  cta_label: string;
  show_reviews: boolean;
  config: LandingConfig;
  product: { slug: string; status: string } | null;
};

type RawLandingRow = Omit<LandingPage, "config"> & { config?: unknown };

const LANDING_COLUMNS =
  "id, slug, title, headline, subheadline, hero_image_path, video_url, benefits, faqs, offer_text, offer_ends_at, cta_label, show_reviews, config, product:products(slug, status)";

function toPage(row: RawLandingRow): LandingPage {
  const benefits = Array.isArray(row.benefits) ? (row.benefits as string[]) : [];
  const faqs = Array.isArray(row.faqs) ? (row.faqs as { q: string; a: string; enabled?: boolean }[]) : [];
  return {
    ...row,
    benefits,
    faqs,
    config: fillStandardTexts(
      normalizeLandingConfig(row.config, {
        benefits,
        offer_ends_at: row.offer_ends_at,
        show_reviews: row.show_reviews,
      }),
      row.cta_label,
    ),
  };
}

export async function getLandingPage(slug: string): Promise<LandingPage | null> {
  "use cache";
  cacheLife("catalog");
  cacheTag("catalog", `landing:${slug}`);
  const db = createSupabasePublicClient();
  if (!db || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { data } = await db
    .from("landing_pages")
    .select(LANDING_COLUMNS)
    .eq("slug", slug)
    .eq("is_published", true)
    .maybeSingle()
    .throwOnError();
  return data ? toPage(data as unknown as RawLandingRow) : null;
}

/**
 * Staff preview: the page with its saved draft on top, read with the signed-in user's session (row-level security keeps
 * drafts from everyone else) and never cached. Callers check the permission.
 */
export async function getLandingPagePreview(slug: string): Promise<LandingPage | null> {
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const db = await createSupabaseServerClient();
  const { data } = await db.from("landing_pages").select(LANDING_COLUMNS).eq("slug", slug).maybeSingle();
  if (!data) return null;
  const row = data as unknown as RawLandingRow;
  const { data: draft } = await db
    .from("landing_page_drafts")
    .select("data")
    .eq("landing_page_id", row.id)
    .maybeSingle();
  if (!draft) return toPage(row);
  const d = draft.data as Partial<RawLandingRow> & { product_id?: string };
  const { data: product } = d.product_id
    ? await db.from("products").select("slug, status").eq("id", d.product_id).maybeSingle()
    : { data: null };
  // The address in use stays the live one until the draft is published.
  return toPage({ ...row, ...d, id: row.id, slug: row.slug, product: product ?? row.product });
}

/** Cost price per variant, for the price check above. Server only: never pass the result to a client component. */
export async function variantCosts(productId: string): Promise<[string, number][]> {
  "use cache";
  cacheLife("catalog");
  cacheTag("catalog");
  const { data } = await createSupabaseAdminClient()
    .from("product_variants")
    .select("id, cost_price")
    .eq("product_id", productId)
    .not("cost_price", "is", null)
    .throwOnError();
  return ((data ?? []) as { id: string; cost_price: number }[]).map((v) => [v.id, v.cost_price]);
}

type BlockSpec = Pick<LayoutSection, "product_source" | "product_limit" | "product_ids">;

/** Products of one product block. Every source is live shop data; sold-out products are left out. */
export async function landingBlockProducts(
  s: BlockSpec,
  current: { id: string; categoryId: string } | null,
): Promise<ProductCardRow[]> {
  const perPage = Math.min(12, s.product_limit);
  const excludeIds = current ? [current.id] : undefined;
  const list = async (f: ProductFilters) => (await listProducts({ ...f, inStock: true, perPage, excludeIds })).items;
  switch (s.product_source) {
    case "best":
      // Only products that really sold; a new shop shows nothing instead of a made-up list.
      return (await list({ sort: "best" })).filter((p) => p.sold_count > 0);
    case "newest":
      return list({ sort: "newest" });
    case "sale":
      return list({ onSale: true, sort: "discount" });
    case "related":
      return current
        ? (await getRelatedProducts(current.id, current.categoryId)).filter((p) => p.available > 0).slice(0, perPage)
        : [];
    case "picked":
      return (await getProductCardsByIds(s.product_ids)).filter((p) => p.available > 0).slice(0, perPage);
    default:
      return list({ featured: true });
  }
}

/** Product lists for every product block that is showing, by section id. */
export async function landingBlocks(
  sections: LayoutSection[],
  current: { id: string; categoryId: string },
): Promise<Record<string, ProductCardRow[]>> {
  const blocks = sections.filter((s) => s.type === "products");
  const lists = await Promise.all(blocks.map((s) => landingBlockProducts(s, current)));
  return Object.fromEntries(blocks.map((s, i) => [s.id, lists[i]!]));
}
