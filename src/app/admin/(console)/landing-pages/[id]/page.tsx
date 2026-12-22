import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand/get-brand";
import { defaultLandingConfig, normalizeLandingConfig } from "@/lib/landing/config";
import { getCategoryOptions } from "@/lib/admin/catalog";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteLandingPage, duplicateLandingPage } from "../actions";
import { fontClasses } from "@/app/fonts";
import { TYPO_FONT_IDS as ALL_LANDING_FONT_IDS } from "@/lib/landing/config";
import { LandingForm, type LandingFormValue } from "./landing-form";
import type { PreviewProduct } from "./live-preview";

export const metadata: Metadata = { title: "Edit Landing Page" };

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

/** Formats a timestamp for a datetime-local input in Bangladesh time. */
const toLocalInput = (iso: string | null) =>
  iso ? new Date(Date.parse(iso) + 6 * 3600_000).toISOString().slice(0, 16) : "";

type ProductQueryRow = {
  id: string;
  name: string;
  slug: string;
  images: { storage_path: string; position: number }[] | null;
  variants:
    | {
        id: string;
        title: string;
        price: number;
        compare_at_price: number | null;
        options: Record<string, string> | null;
        is_active: boolean;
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
        free_delivery: v.options?._free_delivery === "1",
      }));
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      image_path: imgs[0]?.storage_path ?? null,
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
        "id, name, slug, images:product_images(storage_path, position), variants:product_variants(id, title, price, compare_at_price, options, is_active, position)",
      )
      .eq("status", "active")
      .order("name")
      .limit(1000),
  ]);

  const products = mapProducts((productRows ?? []) as unknown as ProductQueryRow[]);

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
    cta_label: "এখনই অর্ডার করুন",
    show_reviews: true,
    is_published: false,
    config: defaultLandingConfig(),
  };

  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
    const { data } = await db.from("landing_pages").select("*").eq("id", id).maybeSingle();
    if (!data) notFound();
    // The linked product may be a draft (created from this editor), which the active-only list leaves out.
    if (data.product_id && !products.some((p) => p.id === data.product_id)) {
      const { data: own } = await db
        .from("products")
        .select(
          "id, name, slug, images:product_images(storage_path, position), variants:product_variants(id, title, price, compare_at_price, options, is_active, position)",
        )
        .eq("id", data.product_id)
        .maybeSingle();
      if (own) products.unshift(...mapProducts([own as unknown as ProductQueryRow]));
    }
    const benefits = Array.isArray(data.benefits) ? (data.benefits as string[]) : [];
    const faqs = Array.isArray(data.faqs) ? (data.faqs as { q: string; a: string }[]) : [];
    initial = {
      id: data.id,
      product_id: data.product_id,
      slug: data.slug,
      title: data.title,
      headline: data.headline,
      subheadline: data.subheadline ?? "",
      hero_image_path: data.hero_image_path ?? "",
      video_url: data.video_url ?? "",
      faqs,
      offer_text: data.offer_text ?? "",
      offer_ends_at: toLocalInput(data.offer_ends_at),
      cta_label: data.cta_label,
      show_reviews: data.show_reviews,
      is_published: data.is_published,
      config: normalizeLandingConfig((data as { config?: unknown }).config, {
        benefits,
        offer_ends_at: data.offer_ends_at,
        show_reviews: data.show_reviews,
      }),
    };
  }

  const canWrite = can(ctx, "marketing.write");

  return (
    <div className="space-y-4">
      {sp.saved ? (
        <p className="rounded-lg border border-emerald-500/30 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-800">
          Landing page saved successfully.
        </p>
      ) : null}

      <LandingForm
        initial={initial}
        products={products}
        categories={categories}
        canWrite={canWrite}
        brandName={brand.name}
        brandPhone={brand.contact.phone}
        fontClassName={fontClasses(ALL_LANDING_FONT_IDS)}
      />

      {initial.id && canWrite ? (
        <div className="flex flex-wrap items-center justify-end gap-2 border-t pt-4">
          <form action={duplicateLandingPage}>
            <input type="hidden" name="id" value={initial.id} />
            <Button type="submit" variant="outline" size="sm">
              Duplicate as draft
            </Button>
          </form>
          <form action={deleteLandingPage}>
            <input type="hidden" name="id" value={initial.id} />
            <Button type="submit" variant="ghost" size="sm" className="text-destructive">
              Delete landing page
            </Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
