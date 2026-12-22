"use server";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { landingConfigSchema, type LandingConfig } from "@/lib/landing/config";
import { stripRichText } from "@/lib/landing/rich-text";
import { landingPriceCheck } from "@/lib/landing/offer-guard";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { fetchRemoteImage } from "@/lib/remote-image";
import { checkImage } from "@/lib/uploads";
import { landingProductSchema, packageSku } from "@/lib/landing/product-input";
import { saveProduct } from "../products/actions";

export type LandingSaveState = { ok?: string; error?: string; id?: string; slug?: string };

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
  is_published: z.boolean().default(false),
  faqs: z.array(faqItemSchema).max(20).default([]),
  config: landingConfigSchema,
});

export type LandingSaveInput = z.input<typeof landingSaveSchema>;

export async function saveLandingPageConfig(input: LandingSaveInput): Promise<LandingSaveState> {
  const ctx = await requirePermission("marketing.write");
  const parsed = landingSaveSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message ?? "Please check the form fields." };
  const v = parsed.data;

  // Derive clean plain-text headline & subheadline from rich text editors for SEO & legacy columns.
  const plainHeadline = (stripRichText(v.config.hero.title_html) || v.headline).trim().slice(0, 200);
  if (plainHeadline.length < 2) {
    return { error: "Enter a Hero Title (at least 2 characters)." };
  }
  const plainSub = (stripRichText(v.config.hero.subtitle_html) || v.subheadline).trim().slice(0, 400);

  // Sync legacy benefits list from feature titles.
  const benefits = v.config.features.items
    .map((f) => f.title.trim())
    .filter(Boolean)
    .slice(0, 20);

  // Validate countdown timestamp when fixed mode is enabled.
  let offerEndsIso: string | null = null;
  if (v.offer_ends_at) {
    const dt = new Date(`${v.offer_ends_at}:00+06:00`);
    if (Number.isNaN(dt.getTime())) return { error: "The countdown end time is not valid." };
    offerEndsIso = dt.toISOString();
  }

  // A pasted https image link becomes one of the shop's own stored images, so it can be shown under the site's
  // security rules. Links that already point at the shop's storage are kept as they are.
  const own = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").replace(/\/$/, "");
  const toStored = async (value: string): Promise<{ path: string } | { error: string }> => {
    if (!/^https:\/\//i.test(value) || (own && value.startsWith(own))) return { path: value };
    const r = await importLandingImageUrl(value);
    return r.path ? { path: r.path } : { error: `Image link not saved (${value.slice(0, 60)}): ${r.error}` };
  };
  if (v.hero_image_path) {
    const r = await toStored(v.hero_image_path);
    if ("error" in r) return { error: r.error };
    v.hero_image_path = r.path;
  }
  for (const img of v.config.showcase.images) {
    const r = await toStored(img.path);
    if ("error" in r) return { error: r.error };
    img.path = r.path;
  }

  // A landing price may only be set for a variant of the chosen product, and must pass the price safety checks.
  if (v.config.offers.items.length) {
    // Cost price is hidden from staff sessions, so it is read with the server key here (the caller has already been
    // checked for marketing.write above) and only used to refuse a price below cost, never sent to the browser.
    const { data: vs } = await createSupabaseAdminClient()
      .from("product_variants")
      .select("id, title, price, cost_price")
      .eq("product_id", v.product_id);
    const rows = new Map(
      (vs ?? []).map((x: { id: string; title: string; price: number; cost_price: number | null }) => [x.id, x]),
    );
    for (const o of v.config.offers.items) {
      const row = rows.get(o.variant_id);
      if (!row) return { error: "A landing price is set for an option that is not part of the chosen product." };
      if (!o.enabled) continue;
      const c = landingPriceCheck({
        price: o.price,
        originalPrice: o.original_price,
        storePrice: row.price,
        costPrice: row.cost_price,
      });
      if (c.level === "block") return { error: `${row.title}: ${c.message}` };
      if (c.level === "confirm" && !o.confirmed) return { error: `${row.title}: ${c.message}` };
    }
  }

  for (const b of v.config.banners.items) {
    const r = await toStored(b.image_path);
    if ("error" in r) return { error: r.error };
    b.image_path = r.path;
  }
  for (const sec of v.config.layout.sections) {
    if (!sec.image_path) continue;
    const r = await toStored(sec.image_path);
    if ("error" in r) return { error: r.error };
    sec.image_path = r.path;
  }

  const row = {
    product_id: v.product_id,
    slug: v.slug,
    title: v.title,
    headline: plainHeadline,
    subheadline: plainSub || null,
    hero_image_path: v.hero_image_path || null,
    video_url: v.video_url || null,
    benefits,
    faqs: v.faqs,
    offer_text: v.offer_text || null,
    offer_ends_at: offerEndsIso,
    cta_label: v.cta_label,
    show_reviews: v.show_reviews,
    is_published: v.is_published,
    config: v.config,
  };

  const db = await createSupabaseServerClient();
  const res = v.id
    ? await db.from("landing_pages").update(row).eq("id", v.id).select("id, slug").single()
    : await db
        .from("landing_pages")
        .insert({ ...row, created_by: ctx.userId })
        .select("id, slug")
        .single();

  if (res.error) {
    if (res.error.code === "23505") return { error: "This page link (/lp/...) is already used. Choose another." };
    if (res.error.message.includes("config")) {
      return {
        error:
          "Database update required: apply migration 20261219000200_landing_page_builder.sql to save the new builder settings.",
      };
    }
    return { error: "Couldn't save the landing page." };
  }

  updateTag(`landing:${res.data.slug}`);
  if (v.slug !== res.data.slug) updateTag(`landing:${v.slug}`);
  return { ok: "Landing page saved.", id: res.data.id, slug: res.data.slug };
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

/** Duplicates an existing landing page as a draft with a unique slug. */
export async function duplicateLandingPage(form: FormData) {
  const ctx = await requirePermission("marketing.write");
  const id = z.string().uuid().parse(form.get("id"));
  const db = await createSupabaseServerClient();
  const { data: src } = await db.from("landing_pages").select("*").eq("id", id).maybeSingle();
  if (!src) redirect("/admin/landing-pages");

  const suffix = crypto.randomUUID().slice(0, 6);
  const newSlug = `${String(src.slug).slice(0, 70)}-${suffix}`;
  const insertRow: Record<string, unknown> = {
    product_id: src.product_id,
    slug: newSlug,
    title: `${String(src.title).slice(0, 110)} (Copy)`,
    headline: src.headline,
    subheadline: src.subheadline,
    hero_image_path: src.hero_image_path,
    video_url: src.video_url,
    benefits: src.benefits,
    faqs: src.faqs,
    offer_text: src.offer_text,
    offer_ends_at: src.offer_ends_at,
    cta_label: src.cta_label,
    show_reviews: src.show_reviews,
    is_published: false,
    created_by: ctx.userId,
  };
  if ("config" in src) {
    insertRow.config = (src.config ?? {}) as LandingConfig;
  }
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
