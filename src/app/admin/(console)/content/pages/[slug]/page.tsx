import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { getBrand } from "@/lib/brand/get-brand";
import { getDeliveryZones } from "@/lib/catalog/queries";
import { blocksToText, parseBlocks } from "@/lib/content/blocks";
import { defaultPage } from "@/lib/content/default-pages";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { PageForm } from "../../forms";

export const metadata: Metadata = { title: "Edit page" };

export default function EditPage({ params }: PageProps<"/admin/content/pages/[slug]">) {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href="/admin/content" className="text-sm text-primary hover:underline">
        Storefront content
      </Link>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content params={params} />
      </Suspense>
    </div>
  );
}

async function Content({ params }: Pick<PageProps<"/admin/content/pages/[slug]">, "params">) {
  await requirePermission("content.write");
  const { slug } = await params;
  const db = await createSupabaseServerClient();
  const { data: page } = await db
    .from("pages")
    .select("slug, title, body, seo_title, seo_description, is_published")
    .eq("slug", slug)
    .maybeSingle()
    .throwOnError();
  if (!page) notFound();
  const blocks = parseBlocks(page.body);
  const template = blocks.length === 0;
  const [brand, zones] = await Promise.all([getBrand(), getDeliveryZones()]);
  return (
    <section className="rounded-lg border bg-card p-4">
      <h1 className="mb-1 text-xl font-semibold">{page.title}</h1>
      {template ? (
        <p className="mb-4 rounded-md bg-warning/10 p-3 text-sm text-warning">
          This page shows a starting template. It&apos;s filled in below: edit it to match how your business works, then
          save. It isn&apos;t legal advice.
        </p>
      ) : null}
      <PageForm page={{ ...page, body: blocksToText(template ? defaultPage(slug, brand, zones) : blocks) }} />
    </section>
  );
}
