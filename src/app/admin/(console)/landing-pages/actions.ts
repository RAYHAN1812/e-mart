"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getProductBySlug, getReviews } from "@/lib/catalog/queries";
import type { ProductCardRow, Review } from "@/lib/catalog/types";
import {
  landingConfigSchema,
  layoutSectionSchema,
  normalizeLandingConfig,
  type LandingConfig,
} from "@/lib/landing/config";
import { rowToForm, type LandingFormValue, type StoredPage } from "@/lib/landing/form-value";
import { landingBlockProducts } from "@/lib/landing/queries";
import { stripRichText } from "@/lib/landing/rich-text";
import { landingPriceCheck } from "@/lib/landing/offer-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchRemoteImage } from "@/lib/remote-image";
import { checkImage } from "@/lib/uploads";
import { landingProductSchema, packageSku } from "@/lib/landing/product-input";
import { saveProduct } from "../products/actions";

export type LandingSaveState = {
  ok?: string;
  error?: string;
  id?: string;
  slug?: string;
  /** Save time of the draft now stored; null when there is none. */
  draftAt?: string | null;
  /** Content the editor should show instead of its own. */
  value?: LandingFormValue;
};

const faqItemSchema = z.object({
  q: z.string().trim().min(1).max(300),
  a: z.string().trim().min(1).max(1500),
  /** A switched-off question stays saved but is not shown to visitors. */
  enabled: z.boolean().optional().default(true),
});

const landingSaveSchema = z.object({
  id: z.string().uuid().optional().or(z.literal("")),
  product_id: z.string().uuid("Choose a product"),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, "Use only lowercase English letters, numbers and - for the link")
    .max(80),
  title: z.string().trim().min(2, "Enter a page title").max(120),
  headline: z.string().trim().max(200).optional().default(""),
  subheadline: z.string().trim().max(400).optional().default(""),
  hero_image_path: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) =>
        !v ||
        /^https:\/\/[^\s]+$/.test(v) ||
        /^\/(?!\/)[A-Za-z0-9/_.-]+$/.test(v) ||
        /^[A-Za-z0-9_-]+(\/[A-Za-z0-9_.-]+)*$/.test(v),
      "Use an uploaded banner, a site path like /samples/hero.jpg, or an https:// link",
    )
    .optional()
    .default(""),
  video_url: z
    .string()
    .trim()
    .max(500)
    .refine((v) => !v || v.startsWith("https://"), "Video link must start with https://")
    .optional()
    .default(""),
  offer_text: z.string().trim().max(200).optional().default(""),
  offer_ends_at: z.string().trim().max(40).optional().default(""),
  cta_label: z.string().trim().min(2, "Enter button text").max(40),
  show_reviews: z.boolean().default(true),
  faqs: z.array(faqItemSchema).max(20).default([]),
  config: landingConfigSchema,
});

export type LandingSaveInput = z.input<typeof landingSaveSchema>;

type Input = z.output<typeof landingSaveSchema>;

/** Refuses a landing price the checkout would not honour. Cost price is read with the server key and never sent out. */
async function priceProblem(productId: string, offers: LandingConfig["offers"]["items"]): Promise<string | null> {
  if (!offers.length) return null;
  const { data: vs } = await createSupabaseAdminClient()
    .from("product_variants")
    .select("id, title, price, cost_price")
    .eq("product_id", productId);
  const rows = new Map(
    (vs ?? []).map((x: { id: string; title: string; price: number; cost_price: number | null }) => [x.id, x]),
  );
  for (const o of offers) {
    const row = rows.get(o.variant_id);
    if (!row) return "A landing price is set for an option that is not part of the chosen product.";
    if (!o.enabled) continue;
    const c = landingPriceCheck({
      price: o.price,
      originalPrice: o.original_price,
      storePrice: row.price,
      costPrice: row.cost_price,
    });
    if (c.level === "block" || (c.level === "confirm" && !o.confirmed)) return `${row.title}: ${c.message}`;
  }
  return null;
}

/** Turns the editor's form into the stored page content, or says what is wrong with it. */
async function pageContent(v: Input): Promise<{ row: Record<string, unknown> } | { error: string }> {
  // Plain-text headline and subheadline for search engines and older columns.
  const headline = (stripRichText(v.config.hero.title_html) || v.headline).trim().slice(0, 200);
  if (headline.length < 2) return { error: "Enter a Hero Title (at least 2 characters)." };
  const subheadline = (stripRichText(v.config.hero.subtitle_html) || v.subheadline).trim().slice(0, 400);

  let offerEndsIso: string | null = null;
  if (v.offer_ends_at) {
    const dt = new Date(`${v.offer_ends_at}:00+06:00`);
    if (Number.isNaN(dt.getTime())) return { error: "The countdown end time is not valid." };
    offerEndsIso = dt.toISOString();
  }
  const priceError = await priceProblem(v.product_id, v.config.offers.items);
  if (priceError) return { error: priceError };

  // A pasted https image link becomes one of the shop's own stored images, so it can be shown under the site's
  // security rules. Links that already point at the shop's storage are kept as they are.
  const own = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  const pictures: [Record<string, unknown>, string][] = [
    [v, "hero_image_path"],
    [v.config.seo, "og_image_path"],
    ...v.config.showcase.images.map((x): [Record<string, unknown>, string] => [x, "path"]),
    ...v.config.reviews.items.map((x): [Record<string, unknown>, string] => [x, "image_path"]),
    ...v.config.banners.items.flatMap((x): [Record<string, unknown>, string][] => [
      [x, "image_path"],
      [x, "mobile_image_path"],
    ]),
    ...v.config.layout.sections.flatMap((x): [Record<string, unknown>, string][] => [
      [x, "image_path"],
      [x.style, "bg_image_path"],
    ]),
  ];
  for (const [holder, key] of pictures) {
    const value = String(holder[key] ?? "");
    if (!/^https:\/\//i.test(value) || (own && value.startsWith(`${own}/`))) continue;
    const r = await importLandingImageUrl(value);
    if (!r.path) return { error: `Image link not saved (${value.slice(0, 60)}): ${r.error}` };
    holder[key] = r.path;
  }

  return {
    row: {
      product_id: v.product_id,
      slug: v.slug,
      title: v.title,
      headline,
      subheadline: subheadline || null,
      hero_image_path: v.hero_image_path || null,
      video_url: v.video_url || null,
      benefits: v.config.features.items.map((f) => f.title.trim()).filter(Boolean),
      faqs: v.faqs,
      offer_text: v.offer_text || null,
      offer_ends_at: offerEndsIso,
      cta_label: v.cta_label,
      show_reviews: v.show_reviews,
      config: v.config,
    },
  };
}

const STALE =
  "Someone else saved this page after you opened it. Copy anything you want to keep, then reload to see their version.";
const NEEDS_UPDATE = "Database update required: apply migration 20261224000100_landing_publishing.sql first.";
const isMissing = (m: string) => /landing_page_drafts|landing_page_versions|publish_landing_page/.test(m);

/**
 * Saves the editor's content as a draft. The live page never changes here. `expected` is the draft's save time the
 * editor knows (null: no draft yet); a newer draft from someone else is refused, not overwritten.
 */
export async function saveLandingDraft(input: LandingSaveInput, expected: string | null): Promise<LandingSaveState> {
  const ctx = await requirePermission("marketing.write");
  const parsed = landingSaveSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form fields." };
  const v = parsed.data;
  const content = await pageContent(v);
  if ("error" in content) return { error: content.error };
  const db = await createSupabaseServerClient();

  const { data: taken } = await db.from("landing_pages").select("id").eq("slug", v.slug).maybeSingle();
  if (taken && taken.id !== v.id) return { error: "This page link (/lp/...) is already used. Choose another." };

  if (!v.id) {
    const { data, error } = await db
      .from("landing_pages")
      .insert({ ...content.row, is_published: false, created_by: ctx.userId })
      .select("id, slug")
      .single();
    if (error) return { error: "Couldn't save the landing page." };
    return { ok: "Saved. It is not online yet.", id: data.id, slug: data.slug, draftAt: null };
  }

  const draft = { data: content.row, updated_by: ctx.userId };
  const res = expected
    ? await db
        .from("landing_page_drafts")
        .update(draft)
        .eq("landing_page_id", v.id)
        .eq("updated_at", expected)
        .select("updated_at")
        .maybeSingle()
    : await db
        .from("landing_page_drafts")
        .insert({ ...draft, landing_page_id: v.id })
        .select("updated_at")
        .maybeSingle();
  if (res.error) {
    if (res.error.code === "23505") return { error: STALE };
    return { error: isMissing(res.error.message) ? NEEDS_UPDATE : "Couldn't save the draft." };
  }
  if (!res.data) return { error: STALE };
  return { ok: "Draft saved. Visitors still see the published page.", id: v.id, draftAt: res.data.updated_at };
}

const uuid = z.string().uuid();

/** Puts the saved draft online in one step and keeps the replaced content in the history. */
export async function publishLandingPage(id: string, expected: string | null): Promise<LandingSaveState> {
  await requirePermission("marketing.write");
  if (!uuid.safeParse(id).success) return { error: "Page not found." };
  const db = await createSupabaseServerClient();
  // Prices may have changed since the draft was saved, so they are checked again before going live.
  const { data: draft } = await db.from("landing_page_drafts").select("data").eq("landing_page_id", id).maybeSingle();
  const { data: page } = await db.from("landing_pages").select("product_id, config").eq("id", id).maybeSingle();
  const next = (draft?.data ?? page) as { product_id: string; config: unknown } | null;
  if (!next) return { error: "Page not found." };
  const { data: product } = await db.from("products").select("status").eq("id", next.product_id).maybeSingle();
  if (product?.status !== "active")
    return {
      error: "The product is not active in the shop, so visitors would see “page not found”. Activate it first.",
    };
  const problem = await priceProblem(next.product_id, normalizeLandingConfig(next.config).offers.items);
  if (problem) return { error: problem };
  return runPublish(db, { p_id: id, p_expected: expected });
}

async function runPublish(
  db: Awaited<ReturnType<typeof createSupabaseServerClient>>,
  args: { p_id: string; p_expected?: string | null; p_version?: number },
): Promise<LandingSaveState> {
  const { data, error } = await db.rpc("publish_landing_page", args);
  if (error) {
    if (error.message.includes("stale_draft")) return { error: STALE };
    if (error.code === "23505") return { error: "This page link (/lp/...) is already used. Choose another." };
    return { error: isMissing(error.message) ? NEEDS_UPDATE : "Couldn't publish. The live page was not changed." };
  }
  const r = data as { version: number; slug: string; old_slug: string };
  updateTag(`landing:${r.slug}`);
  updateTag("landing-pages");
  // Clears the old address too, so a renamed page stops showing there.
  if (r.old_slug !== r.slug) updateTag(`landing:${r.old_slug}`);
  return { ok: `Published as version ${r.version}. Visitors see it now.`, id: args.p_id, slug: r.slug, draftAt: null };
}

/** Takes the page offline. Its content stays and can be published again. */
export async function unpublishLandingPage(id: string): Promise<LandingSaveState> {
  await requirePermission("marketing.write");
  if (!uuid.safeParse(id).success) return { error: "Page not found." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db.rpc("unpublish_landing_page", { p_id: id });
  if (error) return { error: isMissing(error.message) ? NEEDS_UPDATE : "Couldn't take the page offline." };
  updateTag(`landing:${data as string}`);
  updateTag("landing-pages");
  return { ok: "The page is offline. Its link now shows “page not found”." };
}

/** Deletes the unpublished draft and returns the published content to the editor. */
export async function discardLandingDraft(id: string, expected: string): Promise<LandingSaveState> {
  await requirePermission("marketing.write");
  if (!uuid.safeParse(id).success) return { error: "Page not found." };
  const db = await createSupabaseServerClient();
  const { data, error } = await db
    .from("landing_page_drafts")
    .delete()
    .eq("landing_page_id", id)
    .eq("updated_at", expected)
    .select("landing_page_id");
  if (error) return { error: "Couldn't discard the draft." };
  if (!data.length) return { error: STALE };
  const { data: row } = await db.from("landing_pages").select("*").eq("id", id).maybeSingle();
  if (!row) return { error: "Page not found." };
  return { ok: "Draft discarded.", draftAt: null, value: rowToForm(row) };
}

/** Puts an older version straight back online, or opens it in the editor as unsaved changes. */
export async function restoreLandingVersion(
  id: string,
  versionId: number,
  mode: "live" | "editor",
): Promise<LandingSaveState> {
  await requirePermission("marketing.write");
  if (!uuid.safeParse(id).success || !Number.isSafeInteger(versionId)) return { error: "Version not found." };
  const db = await createSupabaseServerClient();
  const { data: v } = await db
    .from("landing_page_versions")
    .select("data")
    .eq("id", versionId)
    .eq("landing_page_id", id)
    .maybeSingle();
  if (!v) return { error: "Version not found." };
  const row = v.data as StoredPage;
  if (mode === "editor") {
    return {
      ok: "Older version opened. Save the draft and publish it to put it online.",
      value: rowToForm({ ...row, id }),
    };
  }
  const problem = await priceProblem(row.product_id, normalizeLandingConfig(row.config).offers.items);
  if (problem) return { error: `${problem} Open this version in the editor to fix it.` };
  return runPublish(db, { p_id: id, p_version: versionId });
}

export type PreviewProductDetail = {
  id: string;
  short_description: string | null;
  images: { storage_path: string; alt: string | null }[];
  rating_avg: number;
  rating_count: number;
  /** Stock per variant id. */
  available: Record<string, number>;
  reviews: Review[];
};

/** What the live preview needs to know about the chosen product. */
export async function previewProduct(productId: string): Promise<PreviewProductDetail | null> {
  await requirePermission("marketing.read");
  if (!uuid.safeParse(productId).success) return null;
  const db = await createSupabaseServerClient();
  const { data: row } = await db.from("products").select("slug, status").eq("id", productId).maybeSingle();
  if (row?.status !== "active") return null;
  const [p, reviews] = await Promise.all([getProductBySlug(row.slug), getReviews(productId)]);
  if (!p) return null;
  return {
    id: p.id,
    short_description: p.short_description,
    images: p.images.map((i) => ({ storage_path: i.storage_path, alt: i.alt })),
    rating_avg: p.rating_avg,
    rating_count: p.rating_count,
    available: Object.fromEntries(p.variants.map((v) => [v.id, v.available])),
    reviews,
  };
}

/** Products a product block would show, for the editor's live preview. */
export async function previewBlockProducts(
  spec: { product_source: string; product_limit: number; product_ids: string[] },
  productId: string,
): Promise<ProductCardRow[]> {
  await requirePermission("marketing.read");
  const p = layoutSectionSchema.safeParse({ ...spec, id: "preview", type: "products" });
  if (!p.success) return [];
  const db = await createSupabaseServerClient();
  const { data } = uuid.safeParse(productId).success
    ? await db.from("products").select("id, category_id").eq("id", productId).maybeSingle()
    : { data: null };
  return landingBlockProducts(p.data, data ? { id: data.id, categoryId: data.category_id } : null);
}

/** Uploads a banner or showcase image to site-media/landing-pages/ after sniffing real image bytes. */
export async function uploadLandingImage(form: FormData): Promise<{ path?: string; error?: string }> {
  await requirePermission("marketing.write");
  const img = await checkImage(form.get("file"));
  if ("error" in img) return { error: img.error };
  const path = `landing-pages/${crypto.randomUUID()}.${img.ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from("site-media")
    .upload(path, img.file, { contentType: img.type, cacheControl: "31536000" });
  if (error) {
    return { error: "Upload failed. File storage may not be set up yet; you can paste an image URL instead." };
  }
  return { path };
}

/**
 * Brings an image from a public https link into the shop's own storage, so it displays under the site's security
 * rules and keeps working if the other site changes. The server downloads and checks the bytes itself.
 */
export async function importLandingImageUrl(url: string): Promise<{ path?: string; error?: string }> {
  await requirePermission("marketing.write");
  if (typeof url !== "string" || url.length > 500) return { error: "That link is too long." };
  const img = await fetchRemoteImage(url);
  if ("error" in img) return { error: img.error };
  const path = `landing-pages/${crypto.randomUUID()}.${img.ext}`;
  const db = await createSupabaseServerClient();
  const { error } = await db.storage
    .from("site-media")
    .upload(path, img.file, { contentType: img.type, cacheControl: "31536000" });
  if (error) return { error: "Upload failed. File storage may not be set up yet." };
  return { path };
}

/** Copies a landing page, with its unpublished changes, to a new offline page with its own link. */
export async function duplicateLandingPage(form: FormData) {
  const ctx = await requirePermission("marketing.write");
  const id = z.string().uuid().parse(form.get("id"));
  const db = await createSupabaseServerClient();
  const [{ data: page }, { data: draft }] = await Promise.all([
    db.from("landing_pages").select("*").eq("id", id).maybeSingle(),
    db.from("landing_page_drafts").select("data").eq("landing_page_id", id).maybeSingle(),
  ]);
  if (!page) redirect("/admin/landing-pages");
  const src = { ...page, ...(draft?.data as object | undefined) } as StoredPage;

  const suffix = crypto.randomUUID().slice(0, 6);
  const newSlug = `${String(src.slug).slice(0, 70)}-${suffix}`;
  const insertRow = {
    product_id: src.product_id,
    slug: newSlug,
    title: `${String(src.title).slice(0, 110)} (Copy)`,
    headline: src.headline,
    subheadline: src.subheadline,
    hero_image_path: src.hero_image_path,
    video_url: src.video_url,
    benefits: src.benefits ?? [],
    faqs: src.faqs ?? [],
    offer_text: src.offer_text,
    offer_ends_at: src.offer_ends_at,
    cta_label: src.cta_label,
    show_reviews: src.show_reviews,
    config: src.config ?? {},
    is_published: false,
    created_by: ctx.userId,
  };
  const { data: created } = await db.from("landing_pages").insert(insertRow).select("id").maybeSingle();
  if (created?.id) redirect(`/admin/landing-pages/${created.id}`);
  redirect("/admin/landing-pages");
}

export async function deleteLandingPage(form: FormData) {
  await requirePermission("marketing.write");
  const id = z.string().uuid().parse(form.get("id"));
  const db = await createSupabaseServerClient();
  const { data } = await db.from("landing_pages").delete().eq("id", id).select("slug").maybeSingle();
  if (data?.slug) updateTag(`landing:${data.slug}`);
  redirect("/admin/landing-pages");
}

export type LandingProductResult = {
  error?: string;
  /** Id of the variant saved as the pre-selected package (never matched by title). */
  defaultVariantId?: string | null;
  product?: {
    id: string;
    name: string;
    slug: string;
    image_path: string | null;
    variants: { id: string; title: string; price: number; compare_at_price: number | null; free_delivery: boolean }[];
  };
};

/**
 * Creates a catalog product from the landing-page editor (through the same admin_save_product path as the product
 * editor) and returns it so the editor can select it. Prices are integer paisa; the browser sends no totals.
 */
export async function createLandingProduct(input: unknown): Promise<LandingProductResult> {
  await requirePermission("marketing.write");
  const parsed = landingProductSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Check the product details." };
  const p = parsed.data;
  const db = await createSupabaseServerClient();
  // Stop accidental duplicates: the same name (ignoring case) already exists.
  const { data: same } = await db.from("products").select("id").ilike("name", p.name.replace(/[%_]/g, "\\$&")).limit(1);
  if (same?.length) return { error: "A product with this name already exists. Use “Select an existing product”." };

  const base = p.name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const suffix = crypto.randomUUID().slice(0, 6);
  const slug = base.length >= 2 ? `${base}-${suffix}` : `product-${suffix}`;
  const pkgs = p.packages;
  // The schema guarantees exactly one default and that it is active.
  const defaultIdx = pkgs.findIndex((x) => x.is_default);
  const saved = await saveProduct({
    name: p.name,
    slug,
    category_id: p.category_id,
    brand_id: null,
    short_description: "",
    description: p.description,
    status: p.status,
    is_featured: false,
    package_select: pkgs.length > 1,
    warranty: "",
    delivery_note: "",
    extra_delivery_fee: 0,
    delivery_fee_inside: null,
    delivery_fee_outside: null,
    free_delivery_min_qty: null,
    seo_title: "",
    seo_description: "",
    specs: [],
    images: p.images.map((path) => ({ storage_path: path, alt: p.name })),
    variants: pkgs.map((x, i) => ({
      sku: packageSku(suffix, i),
      title: x.label,
      options: (pkgs.length > 1
        ? { Package: x.description ? `${x.label} (${x.description})`.slice(0, 160) : x.label }
        : {}) as Record<string, string>,
      price: x.price,
      compare_at_price: x.compare_at && x.compare_at > x.price ? x.compare_at : null,
      cost_price: null,
      is_default: i === defaultIdx,
      is_active: x.active,
      low_stock_threshold: 0,
      track_inventory: p.track_stock,
      initial_stock: p.track_stock ? p.stock : undefined,
    })),
  });
  if (saved.error || !saved.savedId) return { error: saved.error ?? "The product couldn't be saved." };
  const { data: row } = await db
    .from("products")
    .select(
      "id, name, slug, images:product_images(storage_path, position), variants:product_variants(id, title, price, compare_at_price, is_active, is_default, position)",
    )
    .eq("id", saved.savedId)
    .maybeSingle();
  if (!row) return { error: "Saved, but the product couldn't be loaded. Refresh the page." };
  type V = {
    id: string;
    title: string;
    price: number;
    compare_at_price: number | null;
    is_active: boolean;
    is_default: boolean;
    position: number;
  };
  const rows = (row.variants as V[] | null) ?? [];
  const imgs = [...((row.images as { storage_path: string; position: number }[] | null) ?? [])].sort(
    (a, b) => a.position - b.position,
  );
  return {
    defaultVariantId: rows.find((v) => v.is_default && v.is_active)?.id ?? null,
    product: {
      id: row.id as string,
      name: row.name as string,
      slug: row.slug as string,
      image_path: imgs[0]?.storage_path ?? null,
      variants: ((row.variants as V[] | null) ?? [])
        .filter((v) => v.is_active)
        .sort((a, b) => a.position - b.position)
        .map((v) => ({
          id: v.id,
          title: v.title,
          price: v.price,
          compare_at_price: v.compare_at_price,
          free_delivery: false,
        })),
    },
  };
}
