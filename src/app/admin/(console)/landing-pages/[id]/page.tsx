import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ActionButton } from "@/components/admin/action-button";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand/get-brand";
import { defaultLandingConfig, TYPO_FONT_IDS } from "@/lib/landing/config";
import { fillStandardTexts } from "@/lib/landing/layout";
import { fillPackPrices } from "@/lib/landing/packs";
import { landingVariants } from "@/lib/landing/prices";
import { rowToForm, type LandingFormValue, type StoredPage } from "@/lib/landing/form-value";
import { currentTimeMs } from "@/lib/landing/layout";
import { getCategoryOptions } from "@/lib/admin/catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteLandingPage, duplicateLandingPage } from "../actions";
import { fontClasses } from "@/app/fonts";
import { BrandLogo } from "@/components/brand/brand-logo";
import { LandingForm } from "./landing-form";
import type { LandingVersion } from "./landing-history";
import type { PreviewProduct } from "./live-preview";

export const metadata: Metadata = { title: "Edit Landing Page" };

/** Text of the order button on a new page. */
const CTA = "এখনই অর্ডার করুন";

export default function LandingEditPage(props: PageProps<"/admin/landing-pages/[id]">) {
  return (
    <div className="mx-auto max-w-[1400px] space-y-4">
      <Link href="/admin/landing-pages" className="text-sm text-muted-foreground hover:underline">
        ← Landing pages
      </Link>
      <Suspense fallback={<Skeleton className="h-[70vh]" />}>
        <Editor {...props} />
      </Suspense>
    </div>
  );
}

type ProductQueryRow = {
  id: string;
  name: string;
  slug: string;
  free_delivery_min_qty: number | null;
  images: { storage_path: string; position: number }[] | null;
  variants:
    | {
        id: string;
        title: string;
        price: number;
        compare_at_price: number | null;
        options: Record<string, string> | null;
        is_active: boolean;
        is_default: boolean;
        position: number;
      }[]
    | null;
};

const mapProducts = (rows: ProductQueryRow[]): PreviewProduct[] =>
  rows.map((p) => {
    const imgs = [...(p.images ?? [])].sort((a, b) => a.position - b.position);
    const vars = [...(p.variants ?? [])]
      .filter((v) => v.is_active)
      .sort((a, b) => a.position - b.position)
      .map((v) => ({
        id: v.id,
        title: v.title === "Default" ? p.name : v.title,
        price: v.price,
        compare_at_price: v.compare_at_price,
        is_default: v.is_default,
        free_delivery: v.options?._free_delivery === "1",
      }));
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      image_path: imgs[0]?.storage_path ?? null,
      free_delivery_min_qty: p.free_delivery_min_qty,
      variants: vars,
    };
  });

async function Editor({ params, searchParams }: PageProps<"/admin/landing-pages/[id]">) {
  const ctx = await requirePermission("marketing.read");
  const { id } = await params;
  const sp = await searchParams;
  const db = await createSupabaseServerClient();
  const [brand, categories, { data: productRows }] = await Promise.all([
    getBrand(),
    getCategoryOptions(),
    db
      .from("products")
      .select(
        "id, name, slug, free_delivery_min_qty, images:product_images(storage_path, position), variants:product_variants(id, title, price, compare_at_price, options, is_active, is_default, position)",
      )
      .eq("status", "active")
      .order("name")
      .limit(1000)
      .throwOnError(),
  ]);

  const products = mapProducts(productRows as unknown as ProductQueryRow[]);

  const preselectedProduct = typeof sp.product === "string" ? products.find((p) => p.id === sp.product) : undefined;

  let initial: LandingFormValue = {
    product_id: preselectedProduct?.id ?? "",
    slug: preselectedProduct ? preselectedProduct.slug.slice(0, 80) : "",
    title: preselectedProduct ? preselectedProduct.name.slice(0, 120) : "",
    headline: "",
    subheadline: "",
    hero_image_path: "",
    video_url: "",
    faqs: [],
    offer_text: "",
    offer_ends_at: "",
    cta_label: CTA,
    show_reviews: true,
    config: fillStandardTexts(defaultLandingConfig(), CTA),
  };

  let page = { published: false, draftAt: null as string | null, liveSlug: "", versions: [] as LandingVersion[] };

  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
    const [{ data }, { data: draft }, { data: history }, staff] = await Promise.all([
      db.from("landing_pages").select("*").eq("id", id).maybeSingle().throwOnError(),
      // Without this an unread draft would look like no draft, and the next save would replace it.
      db.from("landing_page_drafts").select("data, updated_at").eq("landing_page_id", id).maybeSingle().throwOnError(),
      db
        .from("landing_page_versions")
        .select("id, version, action, restored_from, created_at, created_by, title:data->>title")
        .eq("landing_page_id", id)
        .order("version", { ascending: false })
        .limit(50),
      can(ctx, "staff.manage") ? db.rpc("admin_staff_list") : Promise.resolve({ data: [] }),
    ]);
    if (!data) notFound();
    const who = new Map(((staff.data ?? []) as { user_id: string; email: string }[]).map((x) => [x.user_id, x.email]));
    type HistoryRow = Omit<LandingVersion, "by"> & { created_by: string | null };
    page = {
      published: data.is_published,
      draftAt: draft?.updated_at ?? null,
      liveSlug: data.slug,
      versions: ((history ?? []) as unknown as HistoryRow[]).map(({ created_by, ...v }) => ({
        ...v,
        by: created_by ? (created_by === ctx.userId ? "you" : (who.get(created_by) ?? "another staff member")) : null,
      })),
    };
    initial = rowToForm({ ...(data as StoredPage), ...((draft?.data as Partial<StoredPage>) ?? {}), id: data.id });
    // The linked product may be a draft (created from this editor), which the active-only list leaves out.
    if (initial.product_id && !products.some((p) => p.id === initial.product_id)) {
      const { data: own } = await db
        .from("products")
        .select(
          "id, name, slug, free_delivery_min_qty, images:product_images(storage_path, position), variants:product_variants(id, title, price, compare_at_price, options, is_active, is_default, position)",
        )
        .eq("id", initial.product_id)
        .maybeSingle();
      if (own) products.unshift(...mapProducts([own as unknown as ProductQueryRow]));
    }
  }

  // Packs of older pages took their price from the product: show that price in the box, for staff to keep or change.
  const chosen = products.find((p) => p.id === initial.product_id);
  if (chosen && initial.config.pricing.tiers.some((t) => !t.price)) {
    const options = chosen.variants.map((v) => ({
      ...v,
      available: 1,
      options: v.free_delivery ? { _free_delivery: "1" } : null,
    }));
    const { pricing } = initial.config;
    const now = landingVariants(options, initial.config, currentTimeMs(), chosen.name);
    initial = {
      ...initial,
      config: { ...initial.config, pricing: { ...pricing, tiers: fillPackPrices(pricing.tiers, now) } },
    };
  }

  const canWrite = can(ctx, "marketing.write");

  return (
    <div className="space-y-4">
      <LandingForm
        initial={initial}
        products={products}
        categories={categories}
        canWrite={canWrite}
        brandName={brand.name}
        brandPhone={brand.contact.phone}
        logo={<BrandLogo brand={brand} className="[&_img]:size-8 [&_span]:text-xl" />}
        page={page}
        fontClassName={fontClasses(TYPO_FONT_IDS)}
      />

      {initial.id && canWrite ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          <ActionButton action={duplicateLandingPage} fields={{ id: initial.id }}>
            Duplicate as draft
          </ActionButton>
          <ActionButton
            action={deleteLandingPage}
            fields={{ id: initial.id }}
            question="Delete this landing page for good? Its link stops working."
            yes="Delete"
            variant="ghost"
            className="text-destructive"
          >
            Delete landing page
          </ActionButton>
        </div>
      ) : null}
    </div>
  );
}
