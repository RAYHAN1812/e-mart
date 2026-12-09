import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { can } from "@/lib/auth/permissions";
import { requirePermission } from "@/lib/auth/session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { deleteLandingPage } from "../actions";
import { LandingForm, type LandingFormValue } from "./landing-form";

export const metadata: Metadata = { title: "ল্যান্ডিং পেজ" };

export default function LandingEditPage(props: PageProps<"/admin/landing-pages/[id]">) {
  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <Link href="/admin/landing-pages" className="text-sm text-muted-foreground hover:underline">
        ← ল্যান্ডিং পেজ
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

async function Editor({ params, searchParams }: PageProps<"/admin/landing-pages/[id]">) {
  const ctx = await requirePermission("marketing.read");
  const { id } = await params;
  const sp = await searchParams;
  const db = await createSupabaseServerClient();
  const { data: products } = await db
    .from("products")
    .select("id, name, slug")
    .eq("status", "active")
    .order("name")
    .limit(1000);

  let initial: LandingFormValue = {
    product_id: typeof sp.product === "string" ? sp.product : "",
    slug: "",
    title: "",
    headline: "",
    subheadline: "",
    hero_image_path: "",
    video_url: "",
    benefits: "",
    faqs: "",
    offer_text: "",
    offer_ends_at: "",
    cta_label: "অর্ডার করুন",
    show_reviews: true,
    is_published: false,
  };
  if (id !== "new") {
    if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
    const { data } = await db.from("landing_pages").select("*").eq("id", id).maybeSingle();
    if (!data) notFound();
    initial = {
      id: data.id,
      product_id: data.product_id,
      slug: data.slug,
      title: data.title,
      headline: data.headline,
      subheadline: data.subheadline ?? "",
      hero_image_path: data.hero_image_path ?? "",
      video_url: data.video_url ?? "",
      benefits: (data.benefits as string[]).join("\n"),
      faqs: (data.faqs as { q: string; a: string }[]).map((f) => `${f.q}\n${f.a}`).join("\n\n"),
      offer_text: data.offer_text ?? "",
      offer_ends_at: toLocalInput(data.offer_ends_at),
      cta_label: data.cta_label,
      show_reviews: data.show_reviews,
      is_published: data.is_published,
    };
  }
  const canWrite = can(ctx, "marketing.write");
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">{initial.id ? initial.title : "নতুন ল্যান্ডিং পেজ"}</h1>
        {initial.id ? (
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <a href={`/lp/${initial.slug}`} target="_blank" rel="noreferrer">
                পেজ দেখুন
              </a>
            </Button>
            {canWrite ? (
              <form action={deleteLandingPage}>
                <input type="hidden" name="id" value={initial.id} />
                <Button type="submit" variant="ghost" size="sm" className="text-destructive">
                  মুছে ফেলুন
                </Button>
              </form>
            ) : null}
          </div>
        ) : null}
      </div>
      {sp.saved ? <p className="text-sm text-success">সংরক্ষিত হয়েছে।</p> : null}
      {initial.id && initial.is_published ? (
        <p className="rounded-md bg-secondary p-3 text-sm">
          বিজ্ঞাপনে এই লিংক ব্যবহার করুন, শেষে UTM যোগ করলে কোন বিজ্ঞাপন থেকে অর্ডার এল তা অর্ডারে দেখা যাবে:{" "}
          <code className="break-all">/lp/{initial.slug}?utm_source=facebook&utm_campaign=…</code>
        </p>
      ) : null}
      <LandingForm initial={initial} products={products ?? []} canWrite={canWrite} />
    </>
  );
}
