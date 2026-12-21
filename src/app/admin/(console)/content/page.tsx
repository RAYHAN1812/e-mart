import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { requirePermission } from "@/lib/auth/session";
import { parseBlocks } from "@/lib/content/blocks";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EditToggle } from "../categories/forms";
import { deleteBanner, deleteTestimonial, setTestimonialPublished } from "./actions";
import {
  AddSectionForm,
  BannerForm,
  SectionsForm,
  TestimonialForm,
  type BannerRow,
  type TestimonialRow,
} from "./forms";

export const metadata: Metadata = { title: "Storefront content" };
const placementLabel = {
  hero: "Homepage slider",
  promo_strip: "Announcement bar",
  category: "Category page",
  popup: "Popup",
} as const;

export default function ContentPage() {
  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <h1 className="text-xl font-semibold">Storefront content</h1>
      <Suspense fallback={<Skeleton className="h-[60vh]" />}>
        <Content />
      </Suspense>
    </div>
  );
}

async function Content() {
  await requirePermission("content.write");
  const db = await createSupabaseServerClient();
  const [{ data: banners }, { data: sections }, { data: pages }, { data: categories }, { data: reviews }] =
    await Promise.all([
      db.from("banners").select("*").order("placement").order("position"),
      db.from("homepage_sections").select("id, kind, title, is_active, position, config").order("position"),
      db.from("pages").select("slug, title, kind, is_published, body, updated_at").order("kind").order("title"),
      db.from("categories").select("slug, name").eq("is_active", true).order("position"),
      db
        .from("testimonials")
        .select("id, customer_name, location, body, rating, position, is_published, photo_path")
        .order("position")
        .order("created_at", { ascending: false }),
    ]);
  return (
    <>
      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-1 text-sm font-medium">Homepage layout</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          Choose which sections show and in what order, and change their headings. Sections with “Edit text” let you
          rewrite their wording too; an empty box keeps the built-in text. Slider pictures and the announcement bar are
          under “Banners and announcements” below; footer text and contact details are in Settings.
        </p>
        <SectionsForm key={(sections ?? []).map((x) => x.id).join()} sections={sections ?? []} />
        <div className="mt-4 border-t pt-4">
          <h3 className="mb-2 text-sm font-medium">Add a new section</h3>
          <AddSectionForm categories={categories ?? []} />
        </div>
      </section>

      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">Banners and announcements</h2>
        <ul className="divide-y border-t">
          {((banners ?? []) as BannerRow[]).map((b) => (
            <li key={b.id} className="px-4 py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="w-36 text-muted-foreground">{placementLabel[b.placement]}</span>
                <span className="font-medium">{b.title}</span>
                {!b.is_active ? <Badge tone="neutral">Hidden</Badge> : null}
                {b.ends_at ? (
                  <span className="text-xs text-muted-foreground">
                    Ends {new Date(b.ends_at).toLocaleDateString("en-GB", { day: "numeric", month: "short" })}
                  </span>
                ) : null}
                <form action={deleteBanner} className="ml-auto">
                  <input type="hidden" name="id" value={b.id} />
                  <button type="submit" className="text-destructive hover:underline">
                    Delete
                  </button>
                </form>
              </div>
              <EditToggle label="Edit">
                <BannerForm banner={b} />
              </EditToggle>
            </li>
          ))}
        </ul>
        <div className="border-t p-4">
          <h3 className="mb-3 text-sm font-medium">Add a banner</h3>
          <BannerForm />
        </div>
      </section>

      <section id="customer-reviews" className="rounded-lg border bg-card">
        <h2 className="p-4 pb-1 text-sm font-medium">Customer Reviews (homepage)</h2>
        <p className="px-4 pb-3 text-xs text-muted-foreground">
          Admin-created promotional reviews, not verified customer testimonials. They show without any verified-purchase
          badge, and only published reviews appear on the homepage.
        </p>
        <ul className="divide-y border-t">
          {((reviews ?? []) as TestimonialRow[]).map((r) => (
            <li key={r.id} className="px-4 py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-medium">{r.customer_name}</span>
                <span className="text-muted-foreground">{r.rating ?? 5}★</span>
                <Badge tone={r.is_published ? "success" : "neutral"}>{r.is_published ? "Published" : "Hidden"}</Badge>
                <span className="text-xs text-muted-foreground">Order {r.position}</span>
                <div className="ml-auto flex items-center gap-3">
                  <form action={setTestimonialPublished}>
                    <input type="hidden" name="id" value={r.id} />
                    <input type="hidden" name="publish" value={r.is_published ? "0" : "1"} />
                    <button type="submit" className="text-primary hover:underline">
                      {r.is_published ? "Unpublish" : "Publish"}
                    </button>
                  </form>
                  <form action={deleteTestimonial}>
                    <input type="hidden" name="id" value={r.id} />
                    <button type="submit" className="text-destructive hover:underline">
                      Delete
                    </button>
                  </form>
                </div>
              </div>
              <p className="mt-1 line-clamp-2 text-muted-foreground">{r.body}</p>
              <EditToggle label="Edit">
                <TestimonialForm t={r} />
              </EditToggle>
            </li>
          ))}
        </ul>
        <div className="border-t p-4">
          <h3 className="mb-3 text-sm font-medium">Add a review</h3>
          <TestimonialForm />
        </div>
      </section>

      <section className="rounded-lg border bg-card">
        <h2 className="p-4 pb-2 text-sm font-medium">Pages</h2>
        <ul className="divide-y border-t">
          {(pages ?? []).map((p) => (
            <li key={p.slug} className="flex items-center gap-3 px-4 py-2.5 text-sm">
              <Link href={`/admin/content/pages/${p.slug}`} className="font-medium hover:underline">
                {p.title}
              </Link>
              <span className="text-muted-foreground">/{p.slug}</span>
              {parseBlocks(p.body).length === 0 ? (
                <Badge tone="warning">Starting template, review before launch</Badge>
              ) : null}
              {!p.is_published ? <Badge tone="neutral">Unpublished</Badge> : null}
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
